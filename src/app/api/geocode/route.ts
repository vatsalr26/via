import { defaultProvider } from '@/providers';
import { CACHE } from '@/server/cache';
import { route } from '@/server/route';
import { GeocodeQuery } from '@/server/schemas';

export const GET = route({ name: 'geocode', query: GeocodeQuery, limit: { limit: 120, windowMs: 60_000 }, cache: CACHE.geocode },
  async ({ query: { q, lang, lat, lon }, signal }) => ({
    places: await defaultProvider.searchPlaces({ text: q, locale: lang, focus: lat != null && lon != null ? { lat, lon } : undefined, signal }),
  }));
