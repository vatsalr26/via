import type { ServiceAlert } from './types';

/**
 * Whether an alert matters for a journey between `start` and `end`.
 * An alert with no periods is treated as current. One whose periods all lie outside the
 * journey (a stop moving next week) is for another time, and should not alarm anyone today.
 */
export function alertApplies(a: ServiceAlert, start: string, end: string): boolean {
  if (!a.periods.length) return true;
  const s = Date.parse(start), e = Date.parse(end);
  return a.periods.some(p => {
    const ps = p.start ? Date.parse(p.start) : -Infinity;
    const pe = p.end ? Date.parse(p.end) : Infinity;
    return ps <= e && pe >= s;
  });
}

/** Alerts split into those in effect during the journey and the rest, most serious first. */
export function splitAlerts(list: ServiceAlert[], start: string, end: string) {
  const rank = { severe: 0, warning: 1, unknown: 2, info: 3 } as const;
  const sorted = [...list].sort((a, b) => rank[a.severity] - rank[b.severity]);
  return { now: sorted.filter(a => alertApplies(a, start, end)), later: sorted.filter(a => !alertApplies(a, start, end)) };
}
