import { z } from 'zod';
import { AppError } from './errors';
import { log } from './log';
import { rateLimit, clientId, type Limit } from './rate-limit';

interface RouteConfig<Q, B> {
  name: string;
  query?: z.ZodType<Q>;
  body?: z.ZodType<B>;
  limit: Limit;
  cache: string;
}

interface Ctx<Q, B> { query: Q; body: B; requestId: string; signal: AbortSignal; params: Record<string, string> }

/**
 * Wraps an API route: rate limit, input validation, error mapping, structured logs.
 * Errors always come back as { error: { code, message }, requestId }.
 */
export function route<Q = undefined, B = undefined, R = unknown>(cfg: RouteConfig<Q, B>, run: (ctx: Ctx<Q, B>) => Promise<R>) {
  return async (req: Request, routeCtx?: { params?: Promise<Record<string, string>> }) => {
    const requestId = crypto.randomUUID().slice(0, 8);
    const started = Date.now();
    const headers = { 'x-request-id': requestId };
    try {
      const rl = rateLimit(clientId(req), cfg.name, cfg.limit);
      if (!rl.ok) {
        log('warn', 'api.rate_limited', { route: cfg.name, requestId });
        return Response.json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Wait a moment and try again.' }, requestId },
          { status: 429, headers: { ...headers, 'retry-after': String(rl.retryAfter), 'cache-control': 'no-store' } });
      }
      const url = new URL(req.url);
      const query = cfg.query ? parse(cfg.query, Object.fromEntries(url.searchParams)) : (undefined as Q);
      const body = cfg.body ? parse(cfg.body, await req.json().catch(() => { throw new AppError('BAD_REQUEST', 'Body must be JSON.'); })) : (undefined as B);
      const params = (await routeCtx?.params) ?? {};
      const data = await run({ query, body, requestId, signal: req.signal, params });
      log('info', 'api.ok', { route: cfg.name, requestId, ms: Date.now() - started });
      return Response.json(data, { headers: { ...headers, 'cache-control': cfg.cache } });
    } catch (e) {
      const err = e instanceof AppError ? e : new AppError('INTERNAL', 'Something went wrong on our side.');
      log(err.status >= 500 ? 'error' : 'warn', 'api.error', { route: cfg.name, requestId, code: err.code, ms: Date.now() - started, error: e instanceof AppError ? e.message : e });
      return Response.json({ error: { code: err.code, message: err.message }, requestId }, { status: err.status, headers: { ...headers, 'cache-control': 'no-store' } });
    }
  };
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) throw new AppError('BAD_REQUEST', r.error.issues.map(i => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '));
  return r.data;
}
