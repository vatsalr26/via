import { graphql } from './graphql';

// All queries are checked against the live schema at build time (gql.tada).
// Avoid deprecated fields: see docs/APIS.md.

export const AlertFields = graphql(`
  fragment AlertFields on Alert {
    id
    alertHeaderText(language: $lang)
    alertDescriptionText(language: $lang)
    alertUrl(language: $lang)
    alertSeverityLevel
    alertEffect
    activityPeriods { start end }
  }
`);

export const LegFields = graphql(`
  fragment LegFields on Leg {
    id
    mode
    transitLeg
    duration
    distance
    headsign
    interlineWithPreviousLeg
    rentedBike
    serviceDate
    start { scheduledTime estimated { time delay } }
    end { scheduledTime estimated { time delay } }
    from { name lat lon stop { gtfsId code platformCode wheelchairBoarding } }
    to { name lat lon stop { gtfsId code platformCode wheelchairBoarding } }
    route { gtfsId shortName longName color }
    agency { gtfsId name url fareUrl }
    trip { gtfsId wheelchairAccessible bikesAllowed }
    tripOnServiceDate { realTimeTripState { canceled added updated } }
    legGeometry { points }
    steps { distance relativeDirection streetName bogusName }
    stopCalls {
      stopLocation { ... on Stop { name code } }
      schedule { time { ... on ArrivalDepartureTime { arrival departure } } }
      realTime { arrival { time delay } departure { time delay } }
    }
    alerts { ...AlertFields }
    fareProducts {
      id
      product {
        id
        name
        medium { id name }
        riderCategory { id name isDefault }
        ... on DefaultFareProduct { price { amount currency { code } } }
      }
    }
  }
`, [AlertFields]);

export const PlanQuery = graphql(`
  query Plan(
    $from: PlanLabeledLocationInput!
    $to: PlanLabeledLocationInput!
    $dateTime: PlanDateTimeInput
    $first: Int
    $last: Int
    $after: String
    $before: String
    $modes: PlanModesInput
    $prefs: PlanPreferencesInput
    $locale: Locale
    $lang: String
    $searchWindow: Duration
  ) {
    planConnection(
      origin: $from
      destination: $to
      dateTime: $dateTime
      searchWindow: $searchWindow
      first: $first
      last: $last
      after: $after
      before: $before
      modes: $modes
      preferences: $prefs
      locale: $locale
    ) {
      searchDateTime
      routingErrors { code description }
      pageInfo { startCursor endCursor hasNextPage hasPreviousPage }
      edges {
        node {
          start
          end
          duration
          walkDistance
          walkTime
          numberOfTransfers
          accessibilityScore
          emissionsPerPerson { co2 }
          legs { ...LegFields }
        }
      }
    }
  }
`, [LegFields]);

export const LegQuery = graphql(`
  query Leg($id: String!, $lang: String) {
    leg(id: $id) { ...LegFields }
  }
`, [LegFields]);

export const StoptimeFields = graphql(`
  fragment StoptimeFields on Stoptime {
    serviceDay
    scheduledDeparture
    realtimeDeparture
    departureDelay
    realtime
    realtimeState
    headsign
    pickupType
    trip {
      gtfsId
      wheelchairAccessible
      route { gtfsId shortName mode alerts(types: [ROUTE]) { ...AlertFields } }
    }
  }
`, [AlertFields]);

export const StopFields = graphql(`
  fragment StopFields on Stop {
    gtfsId
    name(language: $lang)
    code
    platformCode
    lat
    lon
    vehicleMode
    wheelchairBoarding
    alerts(types: [STOP]) { ...AlertFields }
    stoptimesWithoutPatterns(numberOfDepartures: $count, omitNonPickups: true, omitCanceled: false, startTime: $startTime) {
      ...StoptimeFields
    }
  }
`, [AlertFields, StoptimeFields]);

export const NearbyQuery = graphql(`
  query Nearby($lat: Float!, $lon: Float!, $radius: Int!, $stops: Int!, $count: Int!, $startTime: Long, $lang: String) {
    stopsByRadius(lat: $lat, lon: $lon, radius: $radius, first: $stops) {
      edges { node { distance stop { ...StopFields } } }
    }
  }
`, [StopFields]);

export const StopQuery = graphql(`
  query Stop($id: String!, $count: Int!, $startTime: Long, $lang: String) {
    stop(id: $id) { ...StopFields parentStation { gtfsId name(language: $lang) } }
    station(id: $id) {
      gtfsId
      name(language: $lang)
      lat
      lon
      stops { ...StopFields }
    }
  }
`, [StopFields]);

export const BikeStationsQuery = graphql(`
  query BikeStations {
    vehicleRentalStations {
      stationId
      name
      lat
      lon
      operative
      realtime
      capacity
      availableVehicles { total }
      availableSpaces { total }
      rentalNetwork { networkId }
    }
  }
`);

export const FeedsQuery = graphql(`
  query Feeds { feeds { feedId } }
`);
