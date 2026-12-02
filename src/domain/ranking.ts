import { summariseFares } from './fares';
import type { Itinerary } from './types';

export type LabelKind = 'recommended' | 'fastest' | 'fewest-changes' | 'cheapest';

/** A reason the UI turns into words. Numbers are minutes, counts or money. */
export type Reason =
  | { key: 'arrives-first'; time: string }
  | { key: 'leaves-last'; time: string }
  | { key: 'shortest-trip'; minutes: number }
  | { key: 'changes'; count: number }
  | { key: 'lowest-fare'; amount: number; currency: string }
  | { key: 'balance'; laterMin: number; fewerChanges: number; lessWalkMin: number }
  | { key: 'only-option' };

export interface Label { kind: LabelKind; reason: Reason }

const minutes = (sec: number) => Math.round(sec / 60);
const cancelled = (it: Itinerary) => it.legs.some(l => l.realtime === 'cancelled');

/** Score used for "recommended": lower is better. Minutes-equivalent. */
export function recommendScore(it: Itinerary, arriveBy: boolean) {
  const time = arriveBy ? -Date.parse(it.start) / 60_000 : Date.parse(it.end) / 60_000;
  const tight = it.legs.some((l, i) => {
    if (!l.transit) return false;
    const next = it.legs.slice(i + 1).find(x => x.transit);
    if (!next) return false;
    const gap = (Date.parse(next.start.estimated ?? next.start.scheduled) - Date.parse(l.end.estimated ?? l.end.scheduled)) / 60_000;
    const walk = it.legs.slice(i + 1, it.legs.indexOf(next)).reduce((s, x) => s + x.duration / 60, 0);
    return gap - walk < 2;
  });
  return time + it.transfers * 6 + (it.walkTime / 60) * 0.5 + (tight ? 5 : 0);
}

/**
 * Labels with reasons: recommended, fastest, fewest changes, and cheapest (only when every
 * option has a complete fare, otherwise "cheapest" could be wrong). Cancelled options get none.
 */
export function labelItineraries(list: Itinerary[], arriveBy = false): Map<string, Label[]> {
  const out = new Map<string, Label[]>(list.map(i => [i.key, []]));
  const ok = list.filter(i => !cancelled(i));
  if (!ok.length) return out;
  const add = (it: Itinerary, l: Label) => out.get(it.key)!.push(l);

  if (ok.length === 1) { add(ok[0]!, { kind: 'recommended', reason: { key: 'only-option' } }); return out; }

  const byTime = [...ok].sort((a, b) => arriveBy ? Date.parse(b.start) - Date.parse(a.start) : Date.parse(a.end) - Date.parse(b.end) || a.duration - b.duration);
  const fastest = byTime[0]!;
  const rec = [...ok].sort((a, b) => recommendScore(a, arriveBy) - recommendScore(b, arriveBy))[0]!;

  if (rec === fastest) {
    add(rec, { kind: 'recommended', reason: arriveBy ? { key: 'leaves-last', time: rec.start } : { key: 'arrives-first', time: rec.end } });
  } else {
    add(rec, { kind: 'recommended', reason: {
      key: 'balance',
      laterMin: Math.abs(minutes((Date.parse(arriveBy ? fastest.start : rec.end) - Date.parse(arriveBy ? rec.start : fastest.end)) / 1000)),
      fewerChanges: Math.max(0, fastest.transfers - rec.transfers),
      lessWalkMin: Math.max(0, minutes(fastest.walkTime - rec.walkTime)),
    } });
    add(fastest, { kind: 'fastest', reason: arriveBy ? { key: 'leaves-last', time: fastest.start } : { key: 'arrives-first', time: fastest.end } });
  }

  const minChanges = Math.min(...ok.map(i => i.transfers));
  const fewest = ok.filter(i => i.transfers === minChanges).sort((a, b) => a.duration - b.duration)[0]!;
  if (fewest.transfers < fastest.transfers && fewest !== rec) add(fewest, { kind: 'fewest-changes', reason: { key: 'changes', count: fewest.transfers } });

  const fares = ok.map(i => [i, summariseFares(i)] as const);
  if (fares.every(([, f]) => f.status === 'complete')) {
    const priced = fares.map(([i, f]) => [i, f.status === 'complete' ? f : null] as const);
    const currencies = new Set(priced.map(([, f]) => f!.currency));
    const amounts = priced.map(([, f]) => f!.total);
    const min = Math.min(...amounts);
    // Only meaningful when prices differ and are in one currency.
    if (currencies.size === 1 && amounts.some(a => a > min)) {
      const [cheap, f] = priced.filter(([, f]) => f!.total === min).sort((a, b) => a[0].duration - b[0].duration)[0]!;
      add(cheap, { kind: 'cheapest', reason: { key: 'lowest-fare', amount: min, currency: f!.currency } });
    }
  }
  return out;
}
