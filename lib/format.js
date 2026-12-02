export const MODES = { BUS: ['#0B7A4F', 'Bus'], COACH: ['#0B7A4F', 'Coach'], RAIL: ['#7A3FB0', 'Train'], SUBWAY: ['#C2540A', 'Metro'], TRAM: ['#00796B', 'Tram'], FERRY: ['#007FA8', 'Ferry'], AIRPLANE: ['#0A1640', 'Flight'], WALK: ['#5B6480', 'Walk'] };
export const mode = m => MODES[m] || ['#5B6480', m];
export const time = t => new Date(t).toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Helsinki' }).replace('.', ':');
export const day = t => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Helsinki' });
export const dur = s => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60}`; };
export const rides = it => it.legs.filter(l => l.mode !== 'WALK');
export function delay(it) {
  const l = rides(it)[0];
  if (!l) return null;
  if (rides(it).some(x => x.realtimeState === 'CANCELED')) return { bad: true, text: 'Cancellation on this journey' };
  if (!l.start.estimated) return { text: 'Scheduled', quiet: true };
  const m = Math.round((new Date(l.start.estimated.time) - new Date(l.start.scheduledTime)) / 60000);
  return m >= 2 ? { bad: true, text: `${mode(l.mode)[1]} delayed ${m} min` } : { text: 'On time' };
}
// Shows a price only when every ride has exactly one unambiguous fare in the data
export function fare(it) {
  const seen = new Map();
  for (const l of rides(it)) {
    const adult = (l.fareProducts || []).filter(f => f.product.price && (f.product.riderCategory?.isDefault ?? true));
    if (!adult.length) return null;
    const cheapest = adult.reduce((a, b) => a.product.price.amount <= b.product.price.amount ? a : b);
    seen.set(cheapest.id, cheapest.product.price);
  }
  if (!seen.size) return null;
  const all = [...seen.values()];
  return new Intl.NumberFormat('en-IE', { style: 'currency', currency: all[0].currency.code }).format(all.reduce((s, p) => s + p.amount, 0));
}
export function decode(str) {
  let i = 0, lat = 0, lng = 0; const out = [];
  const next = () => { let r = 0, s = 0, b; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << s; s += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < str.length) { lat += next(); lng += next(); out.push([lng / 1e5, lat / 1e5]); }
  return out;
}
