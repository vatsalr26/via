import { defaultProvider } from '@/providers';
import { AppError } from '@/server/errors';
import { CACHE } from '@/server/cache';
import { route } from '@/server/route';
import { LegQuery } from '@/server/schemas';

export const GET = route({ name: 'leg', query: LegQuery, limit: { limit: 60, windowMs: 60_000 }, cache: CACHE.live },
  async ({ query: { id, router, lang } }) => {
    const leg = await defaultProvider.refreshLeg(id, router, lang);
    if (!leg) throw new AppError('NOT_FOUND', 'This trip is no longer in the timetable data.');
    return { leg, fetchedAt: new Date().toISOString() };
  });
