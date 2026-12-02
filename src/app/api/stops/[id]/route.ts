import { defaultProvider } from '@/providers';
import { CACHE } from '@/server/cache';
import { AppError } from '@/server/errors';
import { route } from '@/server/route';
import { Locale, StopParams } from '@/server/schemas';
import { z } from 'zod';

export const GET = route({ name: 'stop', query: z.object({ lang: Locale }), limit: { limit: 60, windowMs: 60_000 }, cache: CACHE.live },
  async ({ query: { lang }, params }) => {
    const parsed = StopParams.safeParse({ id: decodeURIComponent(params.id ?? '') });
    if (!parsed.success) throw new AppError('BAD_REQUEST', 'Unknown stop ID format.');
    return defaultProvider.stopDepartures(parsed.data.id, lang);
  });
