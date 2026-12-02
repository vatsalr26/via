import { key } from '../../../lib/digitransit';
import { PLAN } from '../../../lib/query';
import { order, firstWith } from '../../../lib/routers';
const loc = p => ({ label: String(p.name), location: { coordinate: { latitude: Number(p.lat), longitude: Number(p.lon) } } });
// "YYYY-MM-DDTHH:mm" in Finnish local time -> ISO with offset
function helsinki(local) {
  const guess = new Date(local + 'Z');
  const part = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Helsinki', timeZoneName: 'longOffset' }).formatToParts(guess).find(p => p.type === 'timeZoneName').value;
  return local + ':00' + (part.replace('GMT', '') || '+00:00');
}
export async function POST(req) {
  if (!key()) return Response.json({ error: 'NO_KEY' }, { status: 503 });
  try {
    const { from, to, time } = await req.json();
    const when = { earliestDeparture: time ? helsinki(time) : new Date().toISOString() };
    const variables = { from: loc(from), to: loc(to), when };
    const { data, source } = await firstWith(order(from, to), PLAN, variables, d => d.planConnection.edges.length > 0);
    return Response.json({ itineraries: data.planConnection.edges.map(e => e.node), errors: data.planConnection.routingErrors, source });
  } catch (e) { return Response.json({ error: e.message }, { status: 502 }); }
}
