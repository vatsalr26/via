# VIA architecture

VIA is a Next.js 16 app (App Router, React 19, TypeScript strict). It plans public transport
journeys across Finland from open Digitransit data. It sells nothing and has no accounts.

## Layers

```mermaid
flowchart LR
  subgraph Browser
    UI["UI (src/ui, src/app pages)<br/>React client components"]
    Map["Map (src/ui/map)<br/>MapLibre, loaded lazily"]
    Store["Device storage (src/lib/storage)<br/>saved trips, places, stops"]
    SW["Service worker (public/sw.js)<br/>offline shell, never caches /api"]
  end
  subgraph Server["VIA server (Next.js route handlers)"]
    API["API (src/app/api/*)<br/>Zod input, rate limit, logs"]
    Domain["Domain (src/domain)<br/>pure: time, fares, ranking, realtime"]
    Prov["Providers (src/providers)<br/>TransitProvider interface"]
  end
  DT["Digitransit<br/>routing v2 GraphQL + geocoding"]
  Foli["Föli SIRI VM"]
  HSL["HSL MQTT (HFP v2)"]
  OFM["OpenFreeMap tiles"]

  UI -->|fetch /api| API
  API --> Prov
  Prov -->|key in header| DT
  Prov --> Foli
  API --> Domain
  UI --> Domain
  UI --> Store
  Map --> OFM
  Map -->|wss, read only| HSL
```

Rules the code follows:

- **Providers** turn external data into domain types (`src/domain/types.ts`). Every external
  response is checked with Zod (`raw.ts`); GraphQL documents are typed from the schema with
  gql.tada, and compile-time checks fail the build if the schema and the Zod shapes drift apart.
  A new data source implements `TransitProvider` (`src/providers/types.ts`) and is registered in
  `src/providers/index.ts`.
- **Domain** code is pure and has no I/O: Helsinki time and DST, fare summaries, labels with
  reasons, realtime freshness and connection risks, share links and calendar export.
- **API** route handlers go through one wrapper (`src/server/route.ts`): rate limit (salted IP
  hash, forgotten within a minute), Zod validation, a fixed error shape
  `{ error: { code, message }, requestId }`, cache headers per data type and JSON logs with the
  key redacted. The Digitransit key never leaves the server.
- **UI** is client components. The URL holds the search, so links are shareable and the back
  button works. Requests are cancelled when superseded; nothing older than 90 s is labelled live.

## Requests and caching

| Data | Route | Server cache | CDN cache |
|---|---|---|---|
| Place search | `GET /api/geocode` | 24 h in memory | `s-maxage=86400` |
| Plan | `POST /api/plan` | 20 s, identical requests share one upstream call | `no-store` |
| Live leg refresh | `GET /api/leg` | none | `no-store` |
| Departures | `GET /api/departures`, `/api/stops/[id]` | none | `no-store` |
| City bikes | `GET /api/bikes` | 30 s | `s-maxage=30` |
| Föli vehicles | `GET /api/vehicles` | 3 s (Föli's minimum poll) | `s-maxage=3` |

Upstream calls time out after 10 s (6 s for Föli; 12 s for routing) and retry once on network
errors, timeouts and 5xx. A plan request has an overall budget of 22 s across all routers and
fallbacks. The browser client times out after 15 s (26 s for plans) and retries once, except on
504, where the server has already waited.

## Routers

`routerOrder` picks Digitransit routers by area: HSL area → `hsl`, then `finland`; Turku →
`waltti`, `varely`, `finland`; Southwest Finland → `varely`, `finland`; elsewhere `finland`.
A router that answers "outside bounds", "location not found", "no stops in range" or "outside
service period" hands over to the next one.

When a router finds nothing in its default search window (a few hours), or answers empty with no
reason, the same search runs again over 24 h: long-distance and rural services may run only a few
times a day. If there is still no public transport option and the person's options narrow the
search (wheelchair accessible, fewer changes, less walking, transport modes), VIA searches again
without them — wheelchair alone first, since operators' accessibility data is patchy — and returns
`relaxed` with the options it set aside; the UI says so prominently. Paging cursors carry an
`x=<options>:` prefix so earlier/later repeat the same search. Then a last search allows a car or taxi ride
to the first stop and from the last one (`CAR_DROP_OFF` / `CAR_PICKUP`, 12 h window). Rides shorter
than 1.5 km are dropped, the result carries the `NEEDS_RIDE` issue so the UI explains it, and its
paging cursors are prefixed `ride:` so earlier/later keep the same modes. When a search returns
fewer than three routes, the planner loads the next page in the background.

## Security

- Nonce-based Content-Security-Policy per request (`src/proxy.ts`), `strict-dynamic`, no inline
  scripts; API responses get `default-src 'none'`.
- HSTS, `X-Frame-Options: DENY`, `nosniff`, a strict Referrer-Policy and a Permissions-Policy
  that allows only geolocation on this origin (`next.config.ts`).
- Text from feeds is never put into HTML: map markers use `textContent`.

## Saved items and sharing

There are no accounts and no database. Recent places, saved places, saved trips, favourite
stops and options live in the browser's localStorage (`src/lib/storage.ts`), so they work
offline and never leave the device. Sharing works through the URL: a journey link carries the
search (places, time, options), so whoever opens it gets fresh live times; a multi-city link
carries the whole plan, base64url-encoded in `?t=` (`src/domain/share.ts`).

## Tests

- `npm test`: unit tests (domain, share links, colour contrast) and API tests against recorded
  real Digitransit responses (`tests/fixtures`).
- `npm run test:live`: the same paths against the live API (needs the key).
- `node scripts/screens.mjs`: real-browser flows at 390 px and 1440 px with screenshots.
- `npm run verify:links`: every ticket and source link the app shows.
