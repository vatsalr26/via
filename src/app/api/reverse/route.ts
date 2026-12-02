import { providerFor } from '@/providers';
import { CACHE } from '@/server/cache';
import { route } from '@/server/route';
import { PointQuery } from '@/server/schemas';

export const GET = route({ name: 'reverse', query: PointQuery, limit: { limit: 30, windowMs: 60_000 }, cache: CACHE.geocode },
  async ({ query: { lat, lon, lang } }) => ({ place: await providerFor({ lat, lon }).reverse({ lat, lon }, lang) }));
