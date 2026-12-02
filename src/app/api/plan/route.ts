import { helsinkiLocalToISO } from '@/domain/time';
import { providerFor } from '@/providers';
import { CACHE } from '@/server/cache';
import { route } from '@/server/route';
import { PlanBody } from '@/server/schemas';

// Plans are never cached: they carry realtime data.
export const POST = route({ name: 'plan', body: PlanBody, limit: { limit: 30, windowMs: 60_000 }, cache: CACHE.live },
  async ({ body, signal }) => providerFor(body.from, body.to).plan({
    from: body.from,
    to: body.to,
    at: body.when.type === 'now' ? undefined : helsinkiLocalToISO(body.when.at),
    arriveBy: body.when.type === 'arrive',
    cursor: body.cursor,
    prefs: body.prefs,
    locale: body.lang,
    signal,
  }));
