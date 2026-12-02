export const PLAN = `query Plan($from: PlanLabeledLocationInput!, $to: PlanLabeledLocationInput!, $when: PlanDateTimeInput) {
  planConnection(origin: $from, destination: $to, dateTime: $when, first: 6) {
    routingErrors { code description }
    edges { node {
      start end duration walkDistance
      legs {
        mode duration distance headsign realtimeState
        start { scheduledTime estimated { time delay } }
        end { scheduledTime estimated { time delay } }
        from { name lat lon stop { code platformCode } }
        to { name lat lon stop { code platformCode } }
        route { shortName longName }
        agency { name url }
        legGeometry { points }
        fareProducts { id product { name ... on DefaultFareProduct { price { amount currency { code } } riderCategory { isDefault name } } } }
      }
    } }
  }
}`;

export const DEPARTURES = `query Departures($lat: Float!, $lon: Float!) {
  stopsByRadius(lat: $lat, lon: $lon, radius: 600, first: 6) {
    edges { node { distance stop {
      gtfsId name code
      stoptimesWithoutPatterns(numberOfDepartures: 4, omitNonPickups: true) {
        serviceDay scheduledDeparture realtimeDeparture realtime realtimeState headsign
        trip { gtfsId route { shortName mode } }
      }
    } } }
  }
}`;
