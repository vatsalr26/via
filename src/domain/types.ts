// Domain model shared by server and client. Providers map external data into these shapes.

export type Locale = 'en' | 'fi' | 'sv';

export interface LatLon { lat: number; lon: number }

export type PlaceKind = 'city' | 'area' | 'station' | 'airport' | 'stop' | 'venue' | 'street' | 'address' | 'bikestation' | 'my-location' | 'other';

export interface Place extends LatLon {
  /** Full label for the field, e.g. "Kamppi, Helsinki". */
  label: string;
  /** Short name for headings, e.g. "Kamppi". */
  name: string;
  kind: PlaceKind;
  /** Locality, shown under the name. */
  area?: string;
  /** Provider stop or station ID when the place is a stop. */
  stopId?: string;
  id?: string;
}

/** Transport modes VIA shows. Anything else maps to OTHER. */
export type Mode = 'WALK' | 'BICYCLE' | 'BUS' | 'COACH' | 'TRAM' | 'SUBWAY' | 'RAIL' | 'FERRY' | 'AIRPLANE' | 'TAXI' | 'OTHER';
export const TRANSIT_MODES = ['BUS', 'TRAM', 'SUBWAY', 'RAIL', 'FERRY', 'AIRPLANE'] as const;
export type TransitModeChoice = (typeof TRANSIT_MODES)[number];

/** Whether a time is backed by realtime data. */
export type RealtimeStatus = 'live' | 'scheduled' | 'cancelled' | 'added';

export interface TimePoint {
  /** ISO time with offset, from the timetable. */
  scheduled: string;
  /** ISO time with offset from realtime data, when there is any. */
  estimated?: string;
  /** Seconds late (negative = early). Only with realtime data. */
  delaySec?: number;
}

export interface StopRef extends LatLon {
  name: string;
  stopId?: string;
  code?: string;
  platform?: string;
  /** Wheelchair boarding at this stop, from the feed. */
  wheelchair?: Accessibility;
}

export type Accessibility = 'possible' | 'not_possible' | 'unknown';

export interface WalkStep {
  distance: number;
  /** Relative direction from the router, e.g. LEFT, CONTINUE. */
  direction?: string;
  street?: string;
  /** True when the router had no real street name. */
  unnamed?: boolean;
}

export interface StopCall { name: string; code?: string; time: TimePoint }

export interface ServiceAlert {
  id: string;
  header: string;
  description: string;
  url?: string;
  severity: 'info' | 'warning' | 'severe' | 'unknown';
  effect?: string;
  /** ISO ranges when it applies. */
  periods: { start?: string; end?: string }[];
}

export interface FareProductUse {
  /** Same id on several legs = one ticket covers them. */
  useId: string;
  productId: string;
  name: string;
  amount?: number;
  currency?: string;
  riderCategory?: string;
  /** Rider category is the default (adult) one, or the feed gives no category. */
  defaultRider: boolean;
  medium?: string;
}

export interface Agency { name: string; url?: string; fareUrl?: string; id?: string }

export interface Leg {
  /** Router leg ID, used to refresh the leg in live trip mode. */
  id?: string;
  mode: Mode;
  transit: boolean;
  from: StopRef;
  to: StopRef;
  start: TimePoint;
  end: TimePoint;
  /** Seconds. */
  duration: number;
  /** Metres. */
  distance: number;
  headsign?: string;
  route?: { shortName?: string; longName?: string; id?: string; color?: string };
  agency?: Agency;
  /** Feed, e.g. HSL, FOLI, MATKA. From the route or stop ID prefix. */
  feed?: string;
  realtime: RealtimeStatus;
  /** Google encoded polyline. */
  geometry?: string;
  steps: WalkStep[];
  /** Stops between boarding and getting off. */
  stops: StopCall[];
  alerts: ServiceAlert[];
  fares: FareProductUse[];
  tripWheelchair?: Accessibility;
  bikesAllowed?: 'allowed' | 'not_allowed' | 'unknown';
  serviceDate?: string;
  /** Rented city bike. */
  rentedBike?: boolean;
  /** Stays on the same vehicle as the previous leg. */
  interlined?: boolean;
}

export interface Itinerary {
  /** Stable within one result set. */
  key: string;
  start: string;
  end: string;
  /** Seconds. */
  duration: number;
  walkDistance: number;
  walkTime: number;
  transfers: number;
  legs: Leg[];
  co2Grams?: number;
  /** Router's accessibility score 0..1 when wheelchair routing was requested. */
  accessibilityScore?: number;
}

/** Search options VIA may set aside when they rule out every connection. */
export type RelaxableOption = 'wheelchair' | 'fewerChanges' | 'lessWalking' | 'modes';

export type RouterId = 'hsl' | 'waltti' | 'varely' | 'finland';

export type RoutingIssue =
  | 'NO_TRANSIT_CONNECTION'
  | 'NO_TRANSIT_CONNECTION_IN_SEARCH_WINDOW'
  | 'OUTSIDE_SERVICE_PERIOD'
  | 'OUTSIDE_BOUNDS'
  | 'LOCATION_NOT_FOUND'
  | 'NO_STOPS_IN_RANGE'
  | 'WALKING_BETTER_THAN_TRANSIT'
  | 'NO_DIRECT_MODE_CONNECTION'
  /** VIA's own: these routes start or end with a car or taxi ride to the nearest stop. */
  | 'NEEDS_RIDE';

export interface PlanResult {
  itineraries: Itinerary[];
  issues: RoutingIssue[];
  router: RouterId;
  /** Human name of the data set. */
  source: string;
  /** Cursors for earlier and later results. */
  earlier?: string;
  later?: string;
  /** When we received the data (ISO). */
  fetchedAt: string;
  /** The search time the router used. */
  searchDateTime?: string;
  /** Options that had to be ignored because nothing matched them (VIA's fallback). */
  relaxed?: RelaxableOption[];
}

export interface Departure {
  stop: { id: string; name: string; code?: string; platform?: string; distance?: number };
  line: string;
  mode: Mode;
  headsign: string;
  /** Epoch ms of the expected departure (realtime when present). */
  at: number;
  /** Epoch ms of the timetabled departure. */
  scheduledAt: number;
  status: RealtimeStatus;
  delaySec?: number;
  tripId?: string;
  routeId?: string;
  wheelchair?: Accessibility;
}

export interface DeparturesResult {
  departures: Departure[];
  stops: { id: string; name: string; code?: string; distance?: number; lat: number; lon: number; modes: Mode[] }[];
  alerts: ServiceAlert[];
  router: RouterId;
  source: string;
  fetchedAt: string;
}

export interface BikeStation extends LatLon {
  id: string;
  name: string;
  bikes: number;
  spaces?: number;
  operative: boolean;
  realtime: boolean;
  network: string;
}

export interface Vehicle extends LatLon {
  id: string;
  line: string;
  mode: Mode;
  heading?: number;
  /** Epoch ms of the position fix. */
  at: number;
  delaySec?: number;
  headsign?: string;
  feed: 'HSL' | 'FOLI';
}

export interface ApiError { error: { code: string; message: string }; requestId?: string }
