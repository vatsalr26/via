import { providerFor } from '@/providers';
import { CACHE } from '@/server/cache';
import { route } from '@/server/route';
import { BikesQuery } from '@/server/schemas';

export const GET = route({ name: 'bikes', query: BikesQuery, limit: { limit: 60, windowMs: 60_000 }, cache: CACHE.bikes },
  async ({ query: { lat, lon, radius } }) => providerFor({ lat, lon }).bikeStations({ lat, lon, radiusM: radius }));
