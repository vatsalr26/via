import { dt, key } from '../../../lib/digitransit';
export async function GET(req) {
  if (!key()) return Response.json({ error: 'NO_KEY' }, { status: 503 });
  const text = new URL(req.url).searchParams.get('q')?.trim();
  if (!text || text.length < 2) return Response.json([]);
  const params = new URLSearchParams({ text, size: '6', lang: 'en', 'focus.point.lat': '60.2', 'focus.point.lon': '24.94' });
  // /search ranks full names (cities, stations) well; /autocomplete handles half-typed ones. Use both.
  const [search, auto] = await Promise.allSettled(['search', 'autocomplete'].map(e => dt(`/geocoding/v1/${e}?${params}`)));
  if (search.status === 'rejected' && auto.status === 'rejected') return Response.json({ error: auto.reason.message }, { status: 502 });
  const features = [...(search.value?.features.slice(0, 3) || []), ...(auto.value?.features || [])];
  const places = new Map();
  for (const f of features) {
    const { label, name } = f.properties, [lon, lat] = f.geometry.coordinates;
    if (!places.has(label)) places.set(label, { label, name, lon, lat });
  }
  return Response.json([...places.values()].slice(0, 8));
}
