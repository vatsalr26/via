import type { LatLon, RouterId } from '@/domain/types';

type Box = [south: number, north: number, west: number, east: number];
const inBox = ([s, n, w, e]: Box) => (p: LatLon) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e;

// Rough service areas. A wrong guess only costs one extra request, because every router
// answers OUTSIDE_BOUNDS / LOCATION_NOT_FOUND (or nothing useful) and we fall back.
const HSL_AREA = inBox([59.95, 60.55, 24.2, 25.35]);
const TURKU = inBox([60.33, 60.6, 21.95, 22.55]);
const SOUTHWEST = inBox([59.75, 61.25, 21.0, 23.95]);
/** Finland plus Estonia (the finland router covers both). */
export const DIGITRANSIT_AREA = inBox([57.3, 70.2, 19.0, 31.7]);

export const ROUTER_NAMES: Record<RouterId, string> = {
  hsl: 'HSL',
  waltti: 'Waltti',
  varely: 'Varsinais-Suomi',
  finland: 'Finland',
};

/** Routers to try, most specific data first. */
export function routerOrder(...points: LatLon[]): RouterId[] {
  const all = (f: (p: LatLon) => boolean) => points.every(f);
  if (all(HSL_AREA)) return ['hsl', 'finland'];
  if (all(TURKU)) return ['waltti', 'varely', 'finland'];
  if (all(SOUTHWEST)) return ['varely', 'finland'];
  return ['finland'];
}

export function covered(...points: LatLon[]) {
  return points.every(DIGITRANSIT_AREA);
}

export const routerUrl = (r: RouterId) => `https://api.digitransit.fi/routing/v2/${r}/gtfs/v1`;
