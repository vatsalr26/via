import { providerFor } from '@/providers';
import { CACHE } from '@/server/cache';
import { route } from '@/server/route';
import { PointQuery } from '@/server/schemas';

export const GET = route({ name: 'departures', query: PointQuery, limit: { limit: 60, windowMs: 60_000 }, cache: CACHE.live },
  async ({ query: { lat, lon, lang } }) => providerFor({ lat, lon }).nearbyDepartures({ lat, lon, radius: 600, locale: lang }));
