import { dt } from './digitransit.js';
const inBox = ([s, n, w, e]) => p => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e;
const hsl = inBox([59.9, 60.65, 24.0, 25.6]), turku = inBox([60.3, 60.65, 21.8, 22.65]), southwest = inBox([59.8, 61.2, 21.0, 23.9]);
export const NAMES = { hsl: 'HSL', waltti: 'Waltti', varely: 'Varsinais-Suomi', finland: 'Finland' };
// Most specific data set first, the others as backup
export function order(...points) {
  const all = f => points.every(f);
  if (all(hsl)) return ['hsl', 'finland'];
  if (all(turku)) return ['waltti', 'varely', 'finland'];
  if (all(southwest)) return ['varely', 'finland'];
  return ['finland', 'waltti'];
}
export async function firstWith(routers, query, variables, hasData) {
  let empty, failure;
  for (const router of routers) {
    try {
      const d = await dt(`/routing/v2/${router}/gtfs/v1`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) });
      if (d.errors) throw new Error(d.errors[0].message);
      const out = { data: d.data, source: NAMES[router] };
      if (hasData(d.data)) return out;
      empty ??= out;
    } catch (e) { failure = e; }
  }
  if (empty) return empty;
  throw failure;
}
