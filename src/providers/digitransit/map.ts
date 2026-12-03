import type { Accessibility, FareProductUse, Itinerary, Leg, Mode, RealtimeStatus, ServiceAlert, StopRef, TimePoint } from '@/domain/types';
import { parseDurationSec } from '@/domain/time';
import type { RawAlert, RawLeg, RawPlanResponse } from './raw';

const MODES: Record<string, Mode> = {
  WALK: 'WALK', BICYCLE: 'BICYCLE', BUS: 'BUS', COACH: 'COACH', TROLLEYBUS: 'BUS', TRAM: 'TRAM', SUBWAY: 'SUBWAY',
  RAIL: 'RAIL', MONORAIL: 'RAIL', FERRY: 'FERRY', AIRPLANE: 'AIRPLANE', TAXI: 'TAXI',
  // A ride to or from a stop (rural fallback): shown as "Car or taxi".
  CAR: 'TAXI',
};
export const toMode = (m: string | null | undefined): Mode => (m && MODES[m]) || 'OTHER';

export const toAccessibility = (v: string | null | undefined): Accessibility =>
  v === 'POSSIBLE' ? 'possible' : v === 'NOT_POSSIBLE' ? 'not_possible' : 'unknown';

/** "HSL:3001R" -> "HSL". */
export const feedOf = (gtfsId: string | null | undefined) => gtfsId?.split(':')[0] || undefined;

export function toAlert(a: RawAlert): ServiceAlert {
  const sev = a.alertSeverityLevel;
  return {
    id: a.id,
    header: a.alertHeaderText?.trim() || a.alertDescriptionText.trim().split('\n')[0] || '',
    description: a.alertDescriptionText.trim(),
    url: a.alertUrl || undefined,
    severity: sev === 'SEVERE' ? 'severe' : sev === 'WARNING' ? 'warning' : sev === 'INFO' ? 'info' : 'unknown',
    effect: a.alertEffect || undefined,
    periods: a.activityPeriods.map(p => ({ start: p.start || undefined, end: p.end || undefined })),
  };
}

export function toAlerts(list: (RawAlert | null | undefined)[] | null | undefined): ServiceAlert[] {
  const seen = new Map<string, ServiceAlert>();
  for (const a of list ?? []) if (a && !seen.has(a.id)) seen.set(a.id, toAlert(a));
  return [...seen.values()];
}

function time(t: { scheduledTime: string; estimated?: { time: string; delay: string } | null }): TimePoint {
  if (!t.estimated) return { scheduled: t.scheduledTime };
  return { scheduled: t.scheduledTime, estimated: t.estimated.time, delaySec: parseDurationSec(t.estimated.delay) ?? undefined };
}

function stopRef(p: RawLeg['from']): StopRef {
  return {
    name: p.name || '',
    lat: p.lat,
    lon: p.lon,
    stopId: p.stop?.gtfsId,
    code: p.stop?.code || undefined,
    platform: p.stop?.platformCode || undefined,
    wheelchair: p.stop ? toAccessibility(p.stop.wheelchairBoarding) : undefined,
  };
}

export function legStatus(l: RawLeg): RealtimeStatus {
  const s = l.tripOnServiceDate?.realTimeTripState;
  if (s?.canceled) return 'cancelled';
  if (s?.added) return 'added';
  return l.start.estimated || l.end.estimated ? 'live' : 'scheduled';
}

function fares(l: RawLeg): FareProductUse[] {
  return (l.fareProducts ?? []).flatMap(f => {
    if (!f?.product) return [];
    const p = f.product;
    return [{
      useId: f.id,
      productId: p.id,
      name: p.name,
      amount: p.price?.amount,
      currency: p.price?.currency.code,
      riderCategory: p.riderCategory?.name || p.riderCategory?.id || undefined,
      // No category in the feed means the product is the standard one.
      defaultRider: p.riderCategory ? p.riderCategory.isDefault : true,
      medium: p.medium?.name || p.medium?.id || undefined,
    }];
  });
}

export function toLeg(l: RawLeg): Leg {
  const mode = toMode(l.mode);
  const transit = Boolean(l.transitLeg);
  // stopCalls include boarding and alighting stops; keep the ones in between.
  const calls = transit ? l.stopCalls.slice(1, -1) : [];
  return {
    id: l.id || undefined,
    mode,
    transit,
    from: stopRef(l.from),
    to: stopRef(l.to),
    start: time(l.start),
    end: time(l.end),
    duration: l.duration ?? 0,
    distance: l.distance ?? 0,
    headsign: l.headsign || undefined,
    route: l.route ? { shortName: l.route.shortName || undefined, longName: l.route.longName || undefined, id: l.route.gtfsId, color: l.route.color || undefined } : undefined,
    agency: l.agency ? { name: l.agency.name, url: l.agency.url || undefined, fareUrl: l.agency.fareUrl || undefined, id: l.agency.gtfsId } : undefined,
    feed: feedOf(l.route?.gtfsId ?? l.from.stop?.gtfsId),
    realtime: transit ? legStatus(l) : 'scheduled',
    geometry: l.legGeometry?.points || undefined,
    steps: (l.steps ?? []).flatMap(s => s ? [{ distance: s.distance ?? 0, direction: s.relativeDirection || undefined, street: s.bogusName ? undefined : s.streetName || undefined, unnamed: Boolean(s.bogusName) }] : []),
    stops: calls.map(c => {
      const sched = c.schedule?.time?.departure || c.schedule?.time?.arrival || '';
      const rt = c.realTime?.departure || c.realTime?.arrival;
      return {
        name: c.stopLocation.name || '',
        code: c.stopLocation.code || undefined,
        time: rt ? { scheduled: sched, estimated: rt.time, delaySec: parseDurationSec(rt.delay) ?? undefined } : { scheduled: sched },
      };
    }),
    alerts: toAlerts(l.alerts),
    fares: fares(l),
    tripWheelchair: l.trip ? toAccessibility(l.trip.wheelchairAccessible) : undefined,
    bikesAllowed: l.trip ? (l.trip.bikesAllowed === 'ALLOWED' ? 'allowed' : l.trip.bikesAllowed === 'NOT_ALLOWED' ? 'not_allowed' : 'unknown') : undefined,
    serviceDate: l.serviceDate || undefined,
    rentedBike: Boolean(l.rentedBike),
    interlined: Boolean(l.interlineWithPreviousLeg),
  };
}

type RawNode = NonNullable<NonNullable<NonNullable<NonNullable<NonNullable<RawPlanResponse['data']>['planConnection']>['edges']>[number]>['node']>;

export function toItinerary(node: RawNode): Itinerary | null {
  if (!node.start || !node.end) return null;
  const legs = node.legs.flatMap(l => (l ? [toLeg(l)] : []));
  if (!legs.length) return null;
  const key = legs.map(l => `${l.mode}:${l.route?.id ?? ''}:${l.start.scheduled}`).join('|');
  return {
    key,
    start: node.start,
    end: node.end,
    duration: node.duration ?? 0,
    walkDistance: node.walkDistance ?? 0,
    walkTime: node.walkTime ?? 0,
    transfers: node.numberOfTransfers,
    legs,
    co2Grams: node.emissionsPerPerson?.co2 ?? undefined,
    accessibilityScore: node.accessibilityScore ?? undefined,
  };
}
