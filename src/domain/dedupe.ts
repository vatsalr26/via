import type { Itinerary } from './types';

/** First ride's identity: line, scheduled departure and boarding stop. */
const firstRide = (it: Itinerary) => {
  const l = it.legs.find(x => x.transit);
  return l ? `${l.route?.id ?? l.route?.shortName ?? l.mode}|${l.start.scheduled}|${l.from.stopId ?? l.from.name}` : null;
};

/**
 * Removes near-duplicates: options that ride the same first vehicle and arrive within
 * `windowSec` of each other (e.g. "walk 13 min" vs "one metro stop + walk" at the end).
 * Keeps the one with fewer changes, or less walking when the person asked for that;
 * ties go to the earlier arrival. Options that differ by more than the window all stay.
 */
export function dedupeItineraries(list: Itinerary[], opts: { lessWalking?: boolean; windowSec?: number } = {}): Itinerary[] {
  const windowMs = (opts.windowSec ?? 120) * 1000;
  const better = (a: Itinerary, b: Itinerary) => {
    const primary = opts.lessWalking ? a.walkTime - b.walkTime : a.transfers - b.transfers;
    if (primary !== 0) return primary < 0 ? a : b;
    return Date.parse(a.end) <= Date.parse(b.end) ? a : b;
  };
  const kept: Itinerary[] = [];
  for (const it of list) {
    const key = firstRide(it);
    const i = key ? kept.findIndex(k => firstRide(k) === key && Math.abs(Date.parse(k.end) - Date.parse(it.end)) <= windowMs) : -1;
    if (i < 0) kept.push(it);
    else kept[i] = better(kept[i]!, it);
  }
  return kept;
}
