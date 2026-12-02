import { z } from 'zod';
import type { ResultOf } from 'gql.tada';
import type { PlanQuery, LegQuery, NearbyQuery, StopQuery, BikeStationsQuery } from './queries';

// Runtime validation of Digitransit responses. These mirror the queries in queries.ts;
// the type checks at the bottom fail the build if a query and its schema drift apart.

const n = <T extends z.ZodType>(t: T) => t.nullish();
const str = n(z.string());
const num = n(z.number());
const bool = n(z.boolean());

const Estimate = n(z.object({ time: z.string(), delay: z.string() }));
const LegTime = z.object({ scheduledTime: z.string(), estimated: Estimate });

const RawAlert = z.object({
  id: z.string(),
  alertHeaderText: str,
  alertDescriptionText: z.string(),
  alertUrl: str,
  alertSeverityLevel: str,
  alertEffect: str,
  activityPeriods: z.array(z.object({ start: str, end: str })),
});
export type RawAlert = z.infer<typeof RawAlert>;

const RawPlace = z.object({
  name: str,
  lat: z.number(),
  lon: z.number(),
  stop: n(z.object({ gtfsId: z.string(), code: str, platformCode: str, wheelchairBoarding: str })),
});

export const RawLeg = z.object({
  id: str,
  mode: str,
  transitLeg: bool,
  duration: num,
  distance: num,
  headsign: str,
  interlineWithPreviousLeg: bool,
  rentedBike: bool,
  serviceDate: str,
  start: LegTime,
  end: LegTime,
  from: RawPlace,
  to: RawPlace,
  route: n(z.object({ gtfsId: z.string(), shortName: str, longName: str, color: str })),
  agency: n(z.object({ gtfsId: z.string(), name: z.string(), url: z.string(), fareUrl: str })),
  trip: n(z.object({ gtfsId: z.string(), wheelchairAccessible: str, bikesAllowed: str })),
  tripOnServiceDate: n(z.object({ realTimeTripState: n(z.object({ canceled: z.boolean(), added: z.boolean(), updated: z.boolean() })) })),
  legGeometry: n(z.object({ points: str })),
  steps: n(z.array(n(z.object({ distance: num, relativeDirection: str, streetName: str, bogusName: bool })))),
  stopCalls: z.array(z.object({
    stopLocation: z.object({ name: z.string().optional(), code: str }).loose(),
    schedule: n(z.object({ time: n(z.object({ arrival: str, departure: str }).loose()) })),
    realTime: n(z.object({ arrival: Estimate, departure: Estimate })),
  })),
  alerts: n(z.array(n(RawAlert))),
  fareProducts: n(z.array(n(z.object({
    id: z.string(),
    product: n(z.object({
      id: z.string(),
      name: z.string(),
      medium: n(z.object({ id: z.string(), name: str })),
      riderCategory: n(z.object({ id: z.string(), name: str, isDefault: z.boolean() })),
      price: n(z.object({ amount: z.number(), currency: z.object({ code: z.string() }) })),
    })),
  })))),
});
export type RawLeg = z.infer<typeof RawLeg>;

const GraphQLErrors = n(z.array(z.object({ message: z.string() }).loose()));

export const RawPlanResponse = z.object({
  errors: GraphQLErrors,
  data: n(z.object({
    planConnection: n(z.object({
      searchDateTime: str,
      routingErrors: z.array(z.object({ code: z.string(), description: z.string() })),
      pageInfo: z.object({ startCursor: str, endCursor: str, hasNextPage: z.boolean(), hasPreviousPage: z.boolean() }),
      edges: n(z.array(n(z.object({
        node: n(z.object({
          start: str,
          end: str,
          duration: num,
          walkDistance: num,
          walkTime: num,
          numberOfTransfers: z.number(),
          accessibilityScore: num,
          emissionsPerPerson: n(z.object({ co2: num })),
          legs: z.array(n(RawLeg)),
        })),
      })))),
    })),
  })),
});
export type RawPlanResponse = z.infer<typeof RawPlanResponse>;

export const RawLegResponse = z.object({ errors: GraphQLErrors, data: n(z.object({ leg: n(RawLeg) })) });

const RawStoptime = z.object({
  serviceDay: num,
  scheduledDeparture: num,
  realtimeDeparture: num,
  departureDelay: num,
  realtime: bool,
  realtimeState: str,
  headsign: str,
  pickupType: str,
  trip: n(z.object({
    gtfsId: z.string(),
    wheelchairAccessible: str,
    route: z.object({ gtfsId: z.string(), shortName: str, mode: str, alerts: n(z.array(n(RawAlert))) }),
  })),
});
export type RawStoptime = z.infer<typeof RawStoptime>;

export const RawStop = z.object({
  gtfsId: z.string(),
  name: z.string(),
  code: str,
  platformCode: str,
  lat: num,
  lon: num,
  vehicleMode: str,
  wheelchairBoarding: str,
  alerts: n(z.array(n(RawAlert))),
  stoptimesWithoutPatterns: n(z.array(n(RawStoptime))),
});
export type RawStop = z.infer<typeof RawStop>;

export const RawNearbyResponse = z.object({
  errors: GraphQLErrors,
  data: n(z.object({
    stopsByRadius: n(z.object({ edges: n(z.array(n(z.object({ node: n(z.object({ distance: num, stop: n(RawStop) })) })))) })),
  })),
});

export const RawStopResponse = z.object({
  errors: GraphQLErrors,
  data: n(z.object({
    stop: n(RawStop.extend({ parentStation: n(z.object({ gtfsId: z.string(), name: z.string() })) })),
    station: n(z.object({ gtfsId: z.string(), name: z.string(), lat: num, lon: num, stops: n(z.array(n(RawStop))) })),
  })),
});

export const RawBikesResponse = z.object({
  errors: GraphQLErrors,
  data: n(z.object({
    vehicleRentalStations: n(z.array(n(z.object({
      stationId: str,
      name: z.string(),
      lat: num,
      lon: num,
      operative: bool,
      realtime: bool,
      capacity: num,
      availableVehicles: n(z.object({ total: z.number() })),
      availableSpaces: n(z.object({ total: z.number() })),
      rentalNetwork: z.object({ networkId: z.string() }),
    })))),
  })),
});

// ---- compile-time drift checks: the generated query result must fit the Zod schema ----
type Fits<A, B> = [A] extends [B] ? true : false;
type Assert<T extends true> = T;
type _plan = Assert<Fits<ResultOf<typeof PlanQuery>, NonNullable<z.input<typeof RawPlanResponse>['data']>>>;
type _leg = Assert<Fits<ResultOf<typeof LegQuery>, NonNullable<z.input<typeof RawLegResponse>['data']>>>;
type _near = Assert<Fits<ResultOf<typeof NearbyQuery>, NonNullable<z.input<typeof RawNearbyResponse>['data']>>>;
type _stop = Assert<Fits<ResultOf<typeof StopQuery>, NonNullable<z.input<typeof RawStopResponse>['data']>>>;
type _bikes = Assert<Fits<ResultOf<typeof BikeStationsQuery>, NonNullable<z.input<typeof RawBikesResponse>['data']>>>;
