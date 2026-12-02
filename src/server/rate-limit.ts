/**
 * Sliding-window rate limit per client and bucket. In memory, so each server instance
 * counts on its own; on Vercel that is per function instance. A shared store (Upstash,
 * Vercel KV) would make it global but costs money, so it is a later decision.
 */
const hits = new Map<string, number[]>();

export interface Limit { limit: number; windowMs: number }

export function rateLimit(client: string, bucket: string, { limit, windowMs }: Limit, now = Date.now()) {
  const key = `${bucket}:${client}`;
  const recent = (hits.get(key) ?? []).filter(t => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    const retryAfter = Math.ceil((windowMs - (now - recent[0]!)) / 1000);
    return { ok: false as const, retryAfter };
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some(t => now - t < windowMs)) hits.delete(k);
  return { ok: true as const, remaining: limit - recent.length };
}

export function clientId(req: Request) {
  const fwd = req.headers.get('x-forwarded-for');
  return fwd?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}

export function resetRateLimitsForTests() { hits.clear(); }
