import type { VariablesOf } from 'gql.tada';
import { dedupeItineraries } from '@/domain/dedupe';
import type { BikeStation, Departure, DeparturesResult, Itinerary, LatLon, Locale, PlanResult, RouterId, RoutingIssue, ServiceAlert } from '@/domain/types';
import { dedupeDepartures, upcoming } from '@/domain/departures';
import { AppError } from '@/server/errors';
import { TtlCache } from '@/server/cache';
import { log } from '@/server/log';
import type { PlanRequest, TransitProvider } from '../types';
import { query } from './client';
import { reverse, searchPlaces } from './geocode';
import { feedOf, toAlerts, toItinerary, toLeg, toMode, toAccessibility } from './map';
import { BikeStationsQuery, LegQuery, NearbyQuery, PlanQuery, StopQuery } from './queries';
import { RawBikesResponse, RawLegResponse, RawNearbyResponse, RawStopResponse, RawPlanResponse, type RawStop } from './raw';
import { ROUTER_NAMES, covered, routerOrder } from './routers';

// "normal" matches the official Digitransit planners (1.2 m/s), so walks agree with theirs.
const WALK_SPEED = { slow: 0.9, normal: 1.2, fast: 1.6 } as const;

/** Now, to the minute: routers plan by the minute anyway, and identical searches can share a request. */
const nowToMinute = () => new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString();

export function planVariables(req: PlanRequest): VariablesOf<typeof PlanQuery> {
  const { prefs } = req;
  const modes: NonNullable<VariablesOf<typeof PlanQuery>['modes']> = {};
  if (prefs.modes.length) modes.transit = { transit: prefs.modes.map(mode => ({ mode })) };
  if (prefs.bike === 'own') {
    // Cycle all the way, or take the bike on board (only where bikes are allowed).
    modes.direct = ['BICYCLE'];
    modes.transit = { ...modes.transit, access: ['BICYCLE'], egress: ['BICYCLE'], transfer: ['BICYCLE'] };
  } else if (prefs.bike === 'citybike') {
    // Digitransit only accepts rental bikes combined with walking on the same leg.
    modes.direct = ['WALK', 'BICYCLE_RENTAL'];
  }
  const walk: Record<string, number> = { speed: WALK_SPEED[prefs.walkSpeed] };
  if (prefs.lessWalking) walk.reluctance = 5;
  const vars: VariablesOf<typeof PlanQuery> = {
    from: { label: req.from.name, location: { coordinate: { latitude: req.from.lat, longitude: req.from.lon } } },
    to: { label: req.to.name, location: { coordinate: { latitude: req.to.lat, longitude: req.to.lon } } },
    dateTime: req.arriveBy ? { latestArrival: req.at ?? nowToMinute() } : { earliestDeparture: req.at ?? nowToMinute() },
    modes: Object.keys(modes).length ? modes : undefined,
    prefs: {
      street: { walk },
      transit: prefs.fewerChanges ? { transfer: { cost: 600 } } : undefined,
      accessibility: prefs.wheelchair ? { wheelchair: { enabled: true } } : undefined,
    },
    locale: req.locale,
    lang: req.locale,
  };
  if (req.cursor?.direction === 'later') Object.assign(vars, { after: req.cursor.value, first: 5 });
  else if (req.cursor?.direction === 'earlier') Object.assign(vars, { before: req.cursor.value, last: 5 });
  else vars.first = 6;
  return vars;
}

const FALLBACK_CODES = new Set(['OUTSIDE_BOUNDS', 'LOCATION_NOT_FOUND', 'NO_STOPS_IN_RANGE', 'OUTSIDE_SERVICE_PERIOD']);
/** No transit found for these reasons may mean a stop is just beyond walking distance. */
const RIDE_CODES = new Set(['NO_STOPS_IN_RANGE', 'NO_TRANSIT_CONNECTION', 'NO_TRANSIT_CONNECTION_IN_SEARCH_WINDOW']);
/** Cursor prefix for pages of a "ride to the stop" search, so paging keeps the same modes. */
const RIDE_CURSOR = 'ride:';
/** Shorter car legs than this are walkable; such itineraries are dropped from ride results. */
const MIN_RIDE_M = 1500;

type Vars = VariablesOf<typeof PlanQuery>;

// Identical searches within a few seconds (double submit, back/forward, multi-city reorders,
// several people asking the same thing) share one upstream request. Realtime stays fresh
// because entries live only briefly.
const planCache = new TtlCache<RawPlanResponse>(20_000, 400);
export const resetPlanCacheForTests = () => planCache.clear();
function runPlan(router: RouterId, vars: Vars): Promise<RawPlanResponse> {
  return planCache.get(`${router}|${JSON.stringify(vars)}`, () => query(router, PlanQuery, vars, RawPlanResponse));
}

/** Waits for a shared request, but lets this caller stop waiting when it is cancelled. */
function abortable<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return p;
  if (signal.aborted) return Promise.reject(new AppError('UPSTREAM_TIMEOUT', 'Request was cancelled.'));
  return new Promise((resolve, reject) => {
    const stop = () => reject(new AppError('UPSTREAM_TIMEOUT', 'Request was cancelled.'));
    signal.addEventListener('abort', stop, { once: true });
    p.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });
}

const hasTransit = (i: Itinerary) => i.legs.some(l => l.transit);

async function planOn(router: RouterId, vars: Vars, req: PlanRequest, ride: boolean): Promise<PlanResult> {
  let res = await abortable(runPlan(router, vars), req.signal);
  // Long-distance and rural routes may run only a few times a day, beyond the router's
  // default window (a couple of hours). Look across a whole day before saying there is nothing.
  // (The router sometimes answers with nothing and no reason at all: treat that the same.)
  const errs = res.data?.planConnection?.routingErrors ?? [];
  const missed = !errs.length || errs.some(e => e.code === 'NO_TRANSIT_CONNECTION_IN_SEARCH_WINDOW');
  if (missed && !req.cursor && !req.arriveBy && !vars.searchWindow && !res.data?.planConnection?.edges?.length) {
    res = await abortable(runPlan(router, { ...vars, searchWindow: 'PT24H' }), req.signal);
  }
  const conn = res.data?.planConnection;
  if (!conn) throw new AppError('INVALID_UPSTREAM_DATA', 'Digitransit returned no plan.');
  let itineraries = dedupeItineraries((conn.edges ?? []).flatMap(e => (e?.node ? [toItinerary(e.node)] : [])).filter((x): x is Itinerary => x !== null), { lessWalking: req.prefs.lessWalking });
  const issues = conn.routingErrors.map(e => e.code as RoutingIssue);
  if (ride) {
    itineraries = itineraries.filter(i => hasTransit(i) && i.legs.every(l => l.mode !== 'TAXI' || l.distance >= MIN_RIDE_M));
    if (itineraries.some(i => i.legs.some(l => l.mode === 'TAXI'))) issues.push('NEEDS_RIDE');
  }
  const cur = (c: string | null | undefined) => (c ? (ride ? RIDE_CURSOR + c : c) : undefined);
  return {
    itineraries,
    issues,
    router,
    source: ROUTER_NAMES[router],
    earlier: conn.pageInfo.hasPreviousPage ? cur(conn.pageInfo.startCursor) : undefined,
    later: conn.pageInfo.hasNextPage ? cur(conn.pageInfo.endCursor) : undefined,
    fetchedAt: new Date().toISOString(),
    searchDateTime: conn.searchDateTime ?? undefined,
  };
}

/** The same search, but the first or last stop may be reached by car or taxi (rural places). */
function rideVars(vars: Vars): Vars {
  const transit = { ...vars.modes?.transit, access: ['WALK', 'CAR_DROP_OFF'], egress: ['WALK', 'CAR_PICKUP'] } as NonNullable<NonNullable<Vars['modes']>['transit']>;
  // Rural services are sparse: look across half a day (the router's default window is short).
  return { ...vars, modes: { ...vars.modes, transit }, searchWindow: vars.after || vars.before ? undefined : 'PT12H' };
}

async function plan(req: PlanRequest): Promise<PlanResult> {
  if (!covered(req.from, req.to)) throw new AppError('OUTSIDE_COVERAGE', 'VIA plans journeys in Finland (and to Estonia).');
  // Paging a ride search: keep its modes.
  const rideCursor = req.cursor?.value.startsWith(RIDE_CURSOR);
  const cleanReq: PlanRequest = rideCursor && req.cursor ? { ...req, cursor: { ...req.cursor, value: req.cursor.value.slice(RIDE_CURSOR.length) } } : req;
  if (cleanReq.cursor && !cleanReq.cursor.value) throw new AppError('STALE_PAGE', 'This page of results is no longer available.');
  const vars = planVariables(cleanReq);
  if (req.cursor) {
    try {
      return await planOn(req.cursor.router, rideCursor ? rideVars(vars) : vars, cleanReq, !!rideCursor);
    } catch (e) {
      // The router rejects cursors it cannot read (tampered, or from an older timetable).
      if (e instanceof AppError && e.code === 'UPSTREAM_ERROR' && e.message.startsWith('Digitransit:')) throw new AppError('STALE_PAGE', 'This page of results is no longer available.');
      throw e;
    }
  }

  const routers = routerOrder(req.from, req.to);
  let best: PlanResult | undefined;
  let failure: unknown;
  for (const router of routers) {
    try {
      const result = await planOn(router, vars, req, false);
      const { itineraries, issues } = result;
      const acceptable = itineraries.some(hasTransit) || req.prefs.bike !== 'none' || issues.includes('WALKING_BETTER_THAN_TRANSIT')
        || (itineraries.length > 0 && !issues.some(c => FALLBACK_CODES.has(c)) && router === routers.at(-1));
      if (acceptable && itineraries.length) return result;
      // Keep the most useful answer in case no router does better.
      if (!best || (itineraries.length > 0 && best.itineraries.length === 0)) best = result;
      log('info', 'plan.fallback', { router, itineraries: itineraries.length, issues });
    } catch (e) {
      if (e instanceof AppError && (e.code === 'NO_KEY' || e.code === 'UPSTREAM_REJECTED_KEY')) throw e;
      if (req.signal?.aborted) throw e;
      failure = e;
      log('warn', 'plan.router_failed', { router, error: e });
    }
  }
  // Nothing by public transport alone. In the countryside the nearest stop is often a few
  // kilometres away: offer routes that start or end with a car or taxi ride to that stop.
  // Only when a router really answered: after upstream failures there is nothing to improve on.
  if (best && !best.itineraries.some(hasTransit) && req.prefs.bike === 'none' && (!best.issues.length || best.issues.some(c => RIDE_CODES.has(c)))) {
    try {
      const ride = await planOn('finland', rideVars(vars), req, true);
      if (ride.itineraries.length) { log('info', 'plan.ride_fallback', { itineraries: ride.itineraries.length }); return ride; }
    } catch (e) {
      if (req.signal?.aborted) throw e;
      log('warn', 'plan.ride_failed', { error: e });
    }
  }
  if (best) return best;
  throw failure instanceof AppError ? failure : new AppError('UPSTREAM_ERROR', 'Journey planning failed.');
}

const FEED_ROUTER: Record<string, RouterId> = { HSL: 'hsl', HSLlautta: 'hsl', FOLI: 'waltti' };
export const routerForStop = (id: string): RouterId => FEED_ROUTER[feedOf(id) ?? ''] ?? 'finland';

function activeAlerts(alerts: ServiceAlert[], now = Date.now()) {
  return alerts.filter(a => !a.periods.length || a.periods.some(p => (!p.start || Date.parse(p.start) <= now + 3600_000) && (!p.end || Date.parse(p.end) > now)));
}

function stopDepartures(stop: RawStop, distance?: number) {
  const route = (stop.stoptimesWithoutPatterns ?? []).flatMap(t => {
    if (!t?.trip || t.serviceDay == null || t.scheduledDeparture == null) return [];
    const rt = t.realtime && t.realtimeDeparture != null;
    const status = t.realtimeState === 'CANCELED' ? 'cancelled' as const : t.realtimeState === 'ADDED' ? 'added' as const : rt ? 'live' as const : 'scheduled' as const;
    const realtimeSec = t.realtimeDeparture ?? t.scheduledDeparture;
    const d: Departure & { serviceDay: number; scheduledSec: number; realtimeSec: number } = {
      stop: { id: stop.gtfsId, name: stop.name, code: stop.code || undefined, platform: stop.platformCode || undefined, distance },
      line: t.trip.route.shortName || '',
      mode: toMode(t.trip.route.mode ?? stop.vehicleMode),
      headsign: t.headsign || '',
      at: (t.serviceDay + (rt ? realtimeSec : t.scheduledDeparture)) * 1000,
      scheduledAt: (t.serviceDay + t.scheduledDeparture) * 1000,
      status,
      delaySec: rt ? t.departureDelay ?? undefined : undefined,
      tripId: t.trip.gtfsId,
      routeId: t.trip.route.gtfsId,
      wheelchair: toAccessibility(t.trip.wheelchairAccessible),
      serviceDay: t.serviceDay,
      scheduledSec: t.scheduledDeparture,
      realtimeSec,
    };
    return [d];
  });
  const alerts = [...toAlerts(stop.alerts), ...(stop.stoptimesWithoutPatterns ?? []).flatMap(t => toAlerts(t?.trip?.route.alerts))];
  return { departures: route, alerts };
}

function uniqueAlerts(list: ServiceAlert[]) {
  return activeAlerts([...new Map(list.map(a => [a.id, a])).values()]);
}

async function nearbyDepartures({ lat, lon, radius, locale }: LatLon & { radius: number; locale: Locale }): Promise<DeparturesResult> {
  if (!covered({ lat, lon })) throw new AppError('OUTSIDE_COVERAGE', 'VIA shows departures in Finland and Estonia.');
  let empty: DeparturesResult | undefined;
  let failure: unknown;
  for (const router of routerOrder({ lat, lon })) {
    try {
      const res = await query(router, NearbyQuery, { lat, lon, radius, stops: 10, count: 6, lang: locale }, RawNearbyResponse);
      const edges = (res.data?.stopsByRadius?.edges ?? []).flatMap(e => (e?.node?.stop ? [{ distance: e.node.distance ?? undefined, stop: e.node.stop }] : []));
      const parts = edges.map(e => stopDepartures(e.stop, e.distance));
      const result: DeparturesResult = {
        departures: upcoming(dedupeDepartures(parts.flatMap(p => p.departures)), Date.now(), 24),
        stops: edges.map(e => ({ id: e.stop.gtfsId, name: e.stop.name, code: e.stop.code || undefined, distance: e.distance, lat: e.stop.lat ?? lat, lon: e.stop.lon ?? lon, modes: [toMode(e.stop.vehicleMode)] })),
        alerts: uniqueAlerts(parts.flatMap(p => p.alerts)),
        router,
        source: ROUTER_NAMES[router],
        fetchedAt: new Date().toISOString(),
      };
      if (result.departures.length) return result;
      empty ??= result;
    } catch (e) {
      if (e instanceof AppError && (e.code === 'NO_KEY' || e.code === 'UPSTREAM_REJECTED_KEY')) throw e;
      failure = e;
    }
  }
  if (empty) return empty;
  throw failure instanceof AppError ? failure : new AppError('UPSTREAM_ERROR', 'Could not load departures.');
}

async function stopDeparturesById(id: string, locale: Locale) {
  const router = routerForStop(id);
  const res = await query(router, StopQuery, { id, count: 12, lang: locale }, RawStopResponse);
  const station = res.data?.station;
  const stop = res.data?.stop;
  if (!station && !stop) throw new AppError('NOT_FOUND', 'Stop not found.');
  const stops = station ? (station.stops ?? []).flatMap(s => (s ? [s] : [])) : [stop!];
  const parts = stops.map(s => stopDepartures(s));
  return {
    name: station?.name ?? stop!.name,
    lat: station?.lat ?? stop!.lat ?? 0,
    lon: station?.lon ?? stop!.lon ?? 0,
    departures: upcoming(dedupeDepartures(parts.flatMap(p => p.departures)), Date.now(), 30),
    stops: stops.map(s => ({ id: s.gtfsId, name: s.name, code: s.code || undefined, lat: s.lat ?? 0, lon: s.lon ?? 0, modes: [toMode(s.vehicleMode)] })),
    alerts: uniqueAlerts(parts.flatMap(p => p.alerts)),
    router,
    source: ROUTER_NAMES[router],
    fetchedAt: new Date().toISOString(),
  };
}

const bikeCache = new TtlCache<BikeStation[]>(30_000, 10);

function distanceM(a: LatLon, b: LatLon) {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

async function bikeStations({ lat, lon, radiusM }: LatLon & { radiusM: number }) {
  const router = routerOrder({ lat, lon })[0]!;
  const all = await bikeCache.get(router, async () => {
    const res = await query(router, BikeStationsQuery, {}, RawBikesResponse);
    return (res.data?.vehicleRentalStations ?? []).flatMap(s => (s && s.lat != null && s.lon != null ? [{
      id: s.stationId ?? `${s.lat},${s.lon}`,
      name: s.name,
      lat: s.lat,
      lon: s.lon,
      bikes: s.availableVehicles?.total ?? 0,
      spaces: s.availableSpaces?.total ?? undefined,
      operative: Boolean(s.operative),
      realtime: Boolean(s.realtime),
      network: s.rentalNetwork.networkId,
    }] : []));
  });
  const near = all.filter(s => distanceM({ lat, lon }, s) <= radiusM);
  return { stations: near, inSeason: all.some(s => s.operative), router };
}

async function refreshLeg(id: string, router: RouterId, locale: Locale) {
  const res = await query(router, LegQuery, { id, lang: locale }, RawLegResponse, { timeoutMs: 8000 });
  return res.data?.leg ? toLeg(res.data.leg) : null;
}

export const digitransit: TransitProvider = {
  id: 'digitransit',
  attribution: '© Digitransit (CC BY 4.0), map data © OpenStreetMap contributors (ODbL)',
  covers: (...p) => covered(...p),
  searchPlaces,
  reverse,
  plan,
  refreshLeg,
  nearbyDepartures,
  stopDepartures: stopDeparturesById,
  bikeStations,
};
