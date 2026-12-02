import type { BikeStation, DeparturesResult, LatLon, Leg, Locale, Place, PlanResult, RouterId, TransitModeChoice } from '@/domain/types';

export interface PlanPreferences {
  /** Penalise changes more. */
  fewerChanges: boolean;
  /** Penalise walking more. */
  lessWalking: boolean;
  wheelchair: boolean;
  /** Allowed transit modes; all when empty. */
  modes: TransitModeChoice[];
  /** Cycling: none, own bike all the way, or city bike. */
  bike: 'none' | 'own' | 'citybike';
  walkSpeed: 'slow' | 'normal' | 'fast';
}

export interface PlanRequest {
  from: LatLon & { name: string };
  to: LatLon & { name: string };
  /** ISO with offset. */
  at?: string;
  arriveBy: boolean;
  /** Paging cursor and the router it belongs to. */
  cursor?: { value: string; router: RouterId; direction: 'earlier' | 'later' };
  prefs: PlanPreferences;
  locale: Locale;
  signal?: AbortSignal;
}

/**
 * One data source for journeys. Digitransit covers Finland and Estonia today; another
 * country or operator is added by implementing this and registering it in providers/index.ts.
 */
export interface TransitProvider {
  id: string;
  /** Attribution shown with this provider's data. */
  attribution: string;
  covers(...points: LatLon[]): boolean;
  searchPlaces(q: { text: string; locale: Locale; focus?: LatLon; signal?: AbortSignal }): Promise<Place[]>;
  reverse(p: LatLon, locale: Locale): Promise<Place | null>;
  plan(req: PlanRequest): Promise<PlanResult>;
  refreshLeg(id: string, router: RouterId, locale: Locale): Promise<Leg | null>;
  nearbyDepartures(p: LatLon & { radius: number; locale: Locale }): Promise<DeparturesResult>;
  stopDepartures(id: string, locale: Locale): Promise<DeparturesResult & { name: string; lat: number; lon: number }>;
  bikeStations(p: LatLon & { radiusM: number }): Promise<{ stations: BikeStation[]; inSeason: boolean; router: RouterId }>;
}
