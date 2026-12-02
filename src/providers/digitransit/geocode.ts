import { z } from 'zod';
import type { LatLon, Locale, Place } from '@/domain/types';
import { aliasQuery, rankPlaces, type GeoFeature, kindOf } from '@/domain/geocode-rank';
import { fetchJson } from '@/server/http';
import { TtlCache } from '@/server/cache';
import { requireKey } from './client';

const Feature = z.object({
  geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]).rest(z.number()) }),
  properties: z.object({
    id: z.string().optional(),
    name: z.string(),
    label: z.string().optional(),
    layer: z.string(),
    source: z.string().optional(),
    locality: z.string().optional(),
    localadmin: z.string().optional(),
    neighbourhood: z.string().optional(),
    confidence: z.number().optional(),
  }).loose(),
});
const Collection = z.object({ features: z.array(Feature) });

const toFeature = (f: z.infer<typeof Feature>): GeoFeature => ({
  lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], ...f.properties,
});

const BASE = 'https://api.digitransit.fi/geocoding/v1';
const cache = new TtlCache<Place[]>(24 * 3600_000, 2000);

async function call(path: 'search' | 'autocomplete' | 'reverse', params: Record<string, string>, signal?: AbortSignal) {
  const res = await fetchJson(`${BASE}/${path}?${new URLSearchParams(params)}`, {
    headers: { 'digitransit-subscription-key': requireKey() },
  }, { schema: Collection, name: `geocoding/${path}`, timeoutMs: 6000, signal });
  return res.features.map(toFeature);
}

export async function searchPlaces({ text, locale, focus, signal }: { text: string; locale: Locale; focus?: LatLon; signal?: AbortSignal }): Promise<Place[]> {
  const q = aliasQuery(text.trim().replace(/\s+/g, ' ').slice(0, 120));
  if (q.length < 2) return [];
  // Focus defaults to central Helsinki, where most trips start; round it so the cache works.
  const f = focus ?? { lat: 60.17, lon: 24.94 };
  const fp = { 'focus.point.lat': f.lat.toFixed(2), 'focus.point.lon': f.lon.toFixed(2) };
  const key = `${locale}|${q.toLocaleLowerCase('fi')}|${fp['focus.point.lat']},${fp['focus.point.lon']}`;
  return cache.get(key, async () => {
    // The two endpoints fail independently; one is enough to answer.
    const [search, auto] = await Promise.allSettled([
      call('search', { text: q, size: '20', lang: locale, ...fp }, signal),
      call('autocomplete', { text: q, lang: locale, ...fp }, signal),
    ]);
    if (search.status === 'rejected' && auto.status === 'rejected') throw search.reason;
    return rankPlaces({
      text: q,
      search: search.status === 'fulfilled' ? search.value : [],
      autocomplete: auto.status === 'fulfilled' ? auto.value : [],
      focus: f,
    });
  });
}

export async function reverse(p: LatLon, locale: Locale): Promise<Place | null> {
  const list = await call('reverse', { 'point.lat': p.lat.toFixed(6), 'point.lon': p.lon.toFixed(6), size: '1', lang: locale, layers: 'address,street,venue,stop' });
  const f = list[0];
  if (!f) return null;
  return { name: f.name, label: f.label ?? f.name, kind: kindOf(f), area: f.locality ?? f.localadmin, lat: p.lat, lon: p.lon };
}
