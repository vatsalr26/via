import { helsinkiLocalToISO } from '@/domain/time';
import { providerFor } from '@/providers';
import { CACHE } from '@/server/cache';
import { route } from '@/server/route';
import { PlanBody } from '@/server/schemas';

// Plans are never cached by browsers or CDNs: they carry realtime data.
const PLAN_BUDGET_MS = 22_000;
export const POST = route({ name: 'plan', body: PlanBody, limit: { limit: 30, windowMs: 60_000 }, cache: CACHE.live },
  // One overall budget for all routers and fallbacks, below the browser's own timeout.
  async ({ body, signal }) => providerFor(body.from, body.to).plan({
    from: body.from,
    to: body.to,
    at: body.when.type === 'now' ? undefined : helsinkiLocalToISO(body.when.at),
    arriveBy: body.when.type === 'arrive',
    cursor: body.cursor,
    prefs: body.prefs,
    locale: body.lang,
    signal: AbortSignal.any([signal, AbortSignal.timeout(PLAN_BUDGET_MS)]),
  }));
