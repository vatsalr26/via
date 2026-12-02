# VIA rebuild plan

Branch: `rebuild`. Nothing merges to `main` and nothing deploys to production without the owner's OK.
Brief: [VIA_rebuild_prompt.md](VIA_rebuild_prompt.md). Design source: [design-system-v4.pdf](design-system-v4.pdf) (V4, "Plain white, one blue, and colour only where it means a mode").

## Starting point (main @ 3f0b72f)

A single-page Next.js 16 app in plain JavaScript: three API routes (`plan`, `geocode`, `departures`), one client page, a raster OpenStreetMap map. It works with live Digitransit data. Baseline Lighthouse (mobile, local production build): Performance 69, Accessibility 96, Best Practices 96, SEO 90; LCP 0.8 s, TBT 2,720 ms, CLS 0.019, 652 KiB. Raw report: `docs/baseline/lighthouse-before-mobile.json`.

Known gaps: deprecated GraphQL fields (`Leg.realtimeState`), no TypeScript, no validation, no tests, no rate limiting or security headers, OSM tile servers used against their policy for production apps, English only, no PWA.

## External services (checked 2026-12-03, details in [APIS.md](APIS.md))

| Service | Use | Access |
|---|---|---|
| Digitransit routing v2 (`finland`, `hsl`, `waltti`, `varely`) | Plans, stops, departures, alerts, city bikes, leg refresh | Key in `digitransit-subscription-key` header, server only. CC BY 4.0, OSM parts ODbL. |
| Digitransit geocoding v1 (`search`, `autocomplete`, `reverse`) | Place search, my location | Same key |
| OpenFreeMap vector tiles | Base map with a V4 style | No key, commercial use allowed, attribution required |
| HSL HFP MQTT (`wss://mqtt.hsl.fi:443`) | Live HSL vehicles on the map | Open, browser connects directly |
| Föli SIRI VM (`http://data.foli.fi/siri/vm`) | Live Turku buses | Open, CC BY 4.0, proxied (large, plain HTTP) |
| Supabase | Optional accounts and synced saved trips | Not provisioned; migrations only |

The Digitransit GraphQL schema is fetched by introspection (`scripts/fetch-schema.mjs`) and types are generated from it with gql.tada.

## Phase 1: Architecture

- TypeScript strict, `src/` layout, App Router.
- Layers: `src/providers` (external data, one `TransitProvider` interface, Digitransit implementation, Föli vehicles), `src/domain` (pure logic: time, fares, ranking, realtime state, departures, geocode ranking, tickets, sharing), `src/server` (env, fetch with timeout and one retry, cache, rate limit, logging, route wrapper), `src/app/api` (thin routes), `src/ui` and `src/app` (components and pages), `src/i18n`.
- Zod on every API route input and every external response the providers read.
- Security: key stays server-side, CSP and other headers in `next.config.ts`, per-IP rate limit (in-memory per instance; a shared store such as Upstash would cost money, so it is noted, not added), JSON logs with request IDs.
- Supabase: SQL migrations with RLS for profiles, saved places, saved trips and favourite stops. The client is loaded only when `NEXT_PUBLIC_SUPABASE_URL` is set. Signed-out use stores everything on the device. Shared trips use the URL, so they need no database.
- `docs/ARCHITECTURE.md` with a diagram. GitHub Actions CI: type check, lint, unit and integration tests, build, Playwright with recorded fixtures (no key in CI).

## Phase 2: Accuracy

- Router choice by area with fallback (existing logic kept, now tested): HSL area uses `hsl`, Turku uses `waltti` then `varely`, Southwest Finland uses `varely`, everything else `finland`. A regional router's `OUTSIDE_BOUNDS` and `LOCATION_NOT_FOUND` errors trigger fallback.
- Place search: merge `search` and `autocomplete`, rank by layer (city, station, airport, stop, venue, street, address), exact-name match, language (`fi`, `sv`, `en`) and distance. A 50+ query test set in three languages runs against the live API (`npm run test:live`).
- Fares: per-leg fare products grouped by product use ID (one ticket covering several legs), default rider category only, zones from the product, multi-operator trips. Anything missing or ambiguous shows "Check with operator" plus the link.
- Realtime: Live, Scheduled, Cancelled, with last-updated time. Data age is shown and never labelled live once stale.
- After midnight, daylight saving (Europe/Helsinki), holidays (the router's calendars, plus a note on holiday dates), duplicate departures, walk-only and bike-only results.
- `docs/ACCURACY.md`: 20+ trips compared with the official planners (reittiopas.hsl.fi, opas.matka.fi, reittiopas.foli.fi) in a real browser.

## Phase 3: Speed

Targets (mobile): LCP < 2 s, INP < 200 ms, CLS < 0.1, Lighthouse 90+ everywhere. Map loaded after first paint and only when visible; code split per route; `AbortController` for stale requests; debounced search; 10 s timeouts with one retry; cache by data type (geocode 1 day, plans and departures not cached, alerts 60 s, bikes 30 s, vehicles 3 s); results stream in progressively. Before and after numbers in `docs/PERFORMANCE.md`.

## Phase 4: Features

All 13 items in the brief. Notes on approach:
- Earlier and later use `planConnection` cursors. Arrive by uses `latestArrival`.
- Preferences map to `preferences` and `modes` in `planConnection`.
- Live trip mode refreshes each leg with `leg(id)` every 30 s and flags a connection at risk when the estimated arrival plus transfer slack passes the next departure. It then offers a re-plan from that point.
- Live vehicles: HSL over MQTT in the browser, Föli via a 3 s cached proxy. Other cities: none shown, and the map says so.
- City bikes from `vehicleRentalStations`; out of season the map says so.
- Tickets: a curated list of official operator ticket pages, each URL checked by script (`npm run verify:links`) with the date checked. Otherwise the agency URL from the feed. Never "Buy" wording.
- Multi-city: cities and days, reordering, every leg planned live, saved locally, shared by link, exported as `.ics`.
- English, Finnish, Swedish; PWA with offline saved trips clearly marked "Saved".

## Phase 5: Design and UX

V4 tokens as CSS custom properties, extended with dark-mode equivalents. Mobile: full-screen map with a draggable bottom sheet (three snap points, keyboard and screen-reader operable). Desktop: panel plus map. Every state designed with a next step. WCAG 2.2 AA, checked with axe and keyboard walk-throughs.

## Phase 6: Proof

Vitest unit and route tests, Playwright flows plus axe, three persona reviews (tourist at Helsinki Airport, Vantaa commuter, wheelchair user in Turku), privacy page, attribution page, no tracking.

## Working rules

Commit after each working step. After each phase: `npm run check` (types, lint, tests, build), then screenshots at 390 and 1440 px into `docs/screens/`. Blocked items go in [STATUS.md](STATUS.md) and work continues.

## Risks

- The machine's disk is nearly full (about 1 GB free), so builds and screenshots are kept small.
- No Supabase project or Vercel deployment yet. Both need the owner's login or decision.
- Digitransit publishes no numeric rate limits, so the 20-trip comparison and the 50-query test run slowly on purpose.
