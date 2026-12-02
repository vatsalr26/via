# VIA: full rebuild

You are the lead engineer and designer for VIA, a Finland journey planner. The current app (Next.js) works locally with live Digitransit data. Turn it into a product good enough to show users, partners and grant reviewers.

## How to work
- Read the whole codebase, README and docs/ (including the V4 design system) first.
- Write a plan to docs/PLAN.md, then carry on without waiting unless a decision costs money, needs a login or can't be undone.
- Work on a branch called `rebuild`. Commit after each working step. Don't merge to main or deploy to production without my OK. Vercel setup comes later, so work locally.
- After each phase: type check, lint, tests, build, then open the app in a real browser at 390px and 1440px, save screenshots to docs/screens/, and fix what looks wrong.
- If one item is blocked, note it and continue with the rest.
- Never print or commit keys.

## Non-negotiables
- Real data only. No invented routes, times, fares, delays, reviews or availability. Mocks belong only in tests.
- Check every external API's current docs and terms before using it. Don't rely on memory.
- If something is unknown, the UI says so and tells the user where to check.
- We don't sell tickets yet. Never imply we do.
- No dark patterns.

## Phase 1: Architecture
- TypeScript strict, Next.js App Router, clear layers: data providers, domain logic, API routes, UI.
- One provider interface so more operators and countries can be added later.
- Zod validation on all inputs and external responses. Typed GraphQL queries generated from the schema.
- Server-side keys, rate limiting, security headers, structured error logging.
- Supabase only where needed (accounts, saved trips, shared trips), with row level security. The app must fully work signed out. Give me SQL migrations and don't touch other Supabase projects.
- docs/ARCHITECTURE.md with a diagram, and CI with GitHub Actions.

## Phase 2: Accuracy
- Router choice and fallback for Finland, HSL, Waltti and Varsinais-Suomi.
- Place search that ranks cities, stations, airports and landmarks sensibly in Finnish, Swedish and English. Test at least 50 queries.
- Fares: handle rider category, zones, transfers and multi-operator trips. Show "Check with operator" when not certain.
- Label Live, Scheduled and Cancelled, with last-updated time.
- Handle after-midnight service, daylight saving, holidays, duplicate departures and walk-only results.
- Compare at least 20 trips with official planners; record differences in docs/ACCURACY.md.

## Phase 3: Speed
- Mobile targets: LCP under 2 s, INP under 200 ms, CLS under 0.1, Lighthouse 90+ in all categories.
- Lazy-load the map, split code, cancel stale requests, debounce, set timeouts, retry once, cache by data type, never show stale data as live.
- Stream or progressively show results. Report before and after numbers.

## Phase 4: Features
1. Plan: leave now, depart at, arrive by; earlier and later; swap; use my location.
2. Preferences: fewer changes, less walking, wheelchair accessible, choose modes, bikes.
3. Results: recommended, fastest, fewest changes (and cheapest only when fares are complete), each with the reason.
4. Journey view: timeline with when to leave, walking steps, platform, line, direction, intermediate stops, where to get off.
5. Live trip mode: next step, countdown, delay and cancellation warnings, alternative if a connection is at risk.
6. Departures: nearby, by stop, favourite stops.
7. Service alerts on affected routes.
8. Map: route lines, stops, live vehicles where an open feed exists, city bikes.
9. Multi-city trip planner for tourists: several cities over several days, reorder stops, a timeline, save and share by link, add to calendar.
10. Tickets: for each leg, say which ticket is needed and link to the verified official operator page.
11. Recent and saved places and trips.
12. English, Finnish and Swedish.
13. Installable PWA; saved trips readable offline and clearly marked as saved.

## Phase 5: Design and UX
- Follow V4: white, one action blue, colour for transport modes, Bodoni Moda for titles and times, Hanken Grotesk for text. Extend it consistently.
- Mobile first with a draggable bottom sheet; panel and map on desktop.
- First screen answers "what can I do here?": search, my location, example trips, nearby departures, plan a multi-city trip.
- Use proven principles honestly: one primary action, few choices first (Hick), large close targets (Fitts), familiar patterns (Jakob), grouped information, sensible defaults, recognition over recall, instant feedback, undo over confirm.
- Design every state: loading, empty, no route now (offer the next one), outside coverage, partial data, cancelled, offline, location denied, API error. Each gives a next step.
- Purposeful motion around 200 ms, reduced-motion support, dark mode.
- WCAG 2.2 AA with keyboard and screen reader testing.
- Plain, short wording.

## Phase 6: Proof
- Unit tests for domain logic, integration tests for API routes, Playwright for main flows, axe for accessibility.
- Do a critical review as three users: a tourist at Helsinki Airport, a daily commuter in Vantaa, and a wheelchair user in Turku. Fix what you find.
- Privacy page, data attribution, and no tracking without consent.

## Final report
What is done, what is verified and how, speed numbers, screenshots, what isn't working or needs my decision, and the next five improvements.
