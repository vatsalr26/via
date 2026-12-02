import { key } from '../../../lib/digitransit';
import { DEPARTURES } from '../../../lib/query';
import { order, firstWith } from '../../../lib/routers';
export async function GET(req) {
  if (!key()) return Response.json({ error: 'NO_KEY' }, { status: 503 });
  const q = new URL(req.url).searchParams, point = { lat: Number(q.get('lat')), lon: Number(q.get('lon')) };
  try {
    const { data, source } = await firstWith(order(point), DEPARTURES, point, d => d.stopsByRadius.edges.some(e => e.node.stop.stoptimesWithoutPatterns.length));
    // Digitransit can list one trip twice at a stop (a live and a scheduled copy). Keep one, preferring live.
    // Past midnight the live copy can carry the next serviceDay with realtimeDeparture 24 h "behind" scheduled,
    // so compare scheduled instants with whole days taken out of the delay.
    const trips = new Map();
    for (const { node } of data.stopsByRadius.edges) for (const t of node.stop.stoptimesWithoutPatterns) {
      const delay = t.realtimeDeparture - t.scheduledDeparture, shift = Math.round(delay / 86400) * 86400;
      const id = [node.stop.gtfsId, t.trip.gtfsId, t.serviceDay + t.scheduledDeparture + shift].join('|');
      if (!trips.has(id) || t.realtime) trips.set(id, { node, t });
    }
    const departures = [...trips.values()].map(({ node, t }) => ({
      stop: node.stop.name, code: node.stop.code, distance: node.distance, headsign: t.headsign,
      line: t.trip.route.shortName, mode: t.trip.route.mode, realtime: t.realtime, canceled: t.realtimeState === 'CANCELED',
      at: (t.serviceDay + (t.realtime ? t.realtimeDeparture : t.scheduledDeparture)) * 1000,
    })).filter(x => x.at > Date.now() - 60000).sort((a, b) => a.at - b.at).slice(0, 10);
    return Response.json({ departures, source });
  } catch (e) { return Response.json({ error: e.message }, { status: 502 }); }
}
