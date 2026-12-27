# VIA

A public transport route planner for Finland. Free to use, with no accounts and no ticket sales.

![A journey from Tikkurila to Helsinki Central, with each step on the left and the route on the map](docs/screens/p1-journey-1440.png)

I built VIA to answer one question quickly: when do I leave, and what do I take?

## What it does

- Plans routes by train, metro, tram, bus and ferry, anywhere in Finland
- Shows live departures and delays where the operator publishes them
- Plans trips through several cities
- Saves places and trips on your own device
- Makes share links, so someone else can open the same search

<p>
  <img src="docs/screens/p1-results-1440.png" alt="Route results on a computer" width="74%">
  <img src="docs/screens/p1-results-390.png" alt="Route results on a phone" width="22%">
</p>

## Accuracy

I compared 27 trips with the official planners from HSL, Föli and Fintraffic. VIA found the official planner's first suggestion on all 27, with the same line and departure. The trips include night, Sunday and Christmas timetables. The full table and the known gaps are in [docs/ACCURACY.md](docs/ACCURACY.md).

## How it's built

- Next.js, React and TypeScript
- MapLibre for the map
- Digitransit APIs for routes, timetables and place search, with every response checked by Zod
- Vitest for unit tests, Playwright and axe for browser and accessibility tests

The Digitransit key stays on the server. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the structure, and [docs/PERFORMANCE.md](docs/PERFORMANCE.md) has the speed measurements.

## Run it

You need Node 20.11 or newer and a free Digitransit key.

1. Register at https://portal-api.digitransit.fi, subscribe to the Digitransit APIs and copy the key from your profile.
2. Run `cp .env.example .env.local` and paste the key after `DIGITRANSIT_KEY=`.
3. Run `npm install`, then `npm run dev`, and open http://localhost:3000.

`npm run check` runs the type check, linter, unit tests and build.

To deploy on Vercel, import the repo and add `DIGITRANSIT_KEY` as an environment variable.

## Data credits

- Routes and times: © Digitransit (CC BY 4.0)
- Live vehicles: HSL and Föli (CC BY 4.0)
- Map: © OpenFreeMap, © OpenMapTiles, data © OpenStreetMap contributors (ODbL)

Prices show only when the data includes them.
