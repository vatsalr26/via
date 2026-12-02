# Performance

Measured on 2026-12-03 against a local production build (`next build && next start`), with
Lighthouse 12 in Google Chrome. The "mobile" preset is a Moto G Power profile with a 4× slower CPU on slow 4G.
There is no field data yet (nothing is deployed), so these are lab numbers only.

## Before and after (mobile, home page)

| | Before (main, 2026-12-03) | After (rebuild) |
|---|---|---|
| Performance score | 69 | 95–97 (three runs) |
| Accessibility / Best practices / SEO | 96 / 96 / 90 | 100 / 100 / 100 |
| Total blocking time | 2,718 ms | 43–65 ms |
| Cumulative layout shift | 0.019 | 0 |
| Page weight | 652 KiB | 269 KiB |
| LCP, simulated (Lighthouse default) | 0.77 s | 2.7–3.0 s, see note |
| LCP, DevTools throttling (applied, not simulated) | — | 0.78–0.91 s (score 98–99) |
| LCP, observed in the trace | 1.17 s | 0.11 s (same as first paint) |

The simulated LCP went up while the real one went down by a factor of ten. The old page painted
late but loaded its scripts after first paint, and the simulation rewards that pattern.

The "before" report is in `docs/baseline/lighthouse-before-mobile.json`.

### Note on the simulated LCP

The largest element is the paragraph under the search box. It is in the server HTML and paints
together with first paint, at 106 ms in the trace. Lighthouse's default mode does not use that
time; it simulates the load. Because Next.js requests its scripts in the `<head>`, the simulation
counts their CPU time on the slow phone before the paint, even though the paint does not wait for
them. With throttling applied for real (DevTools mode), LCP is 0.8–0.9 s. **The brief's target of
LCP < 2 s is met in the real-throttled and observed runs, but not by the simulated number.** PageSpeed Insights
will show the simulated number. Reducing it further means shipping less framework JavaScript on
the first page, which is listed as a next step.

## Other pages (mobile, simulated)

| Page | Before | After |
|---|---|---|
| Results (`/?from=…&to=…`) | 61 (TBT 3,749 ms) | 91–92 (TBT 82–184 ms) |
| Stop page | 84 | 93 |
| Departures, Trips, Saved, Privacy | — | 96–97 |

## What made the difference

- **Map on demand.** MapLibre is about 60% of the JavaScript. Phones load it after the first touch,
  scroll or key press (in an idle callback, so the tap itself stays fast), or when the person taps
  "Show map". Desktops load it after 2.5 s idle, or at once when there is a route to draw.
- **No render-blocking CSS.** `experimental.inlineCss` puts the stylesheet in the HTML.
- **Self-hosted, subset fonts** through `next/font/local` (four WOFF2 files, about 14 KB each, preloaded).
- **Server-rendered first view** with the dictionary for one language only.
- **Fewer re-renders.** Derived state instead of effects (React Compiler rules on), and stale
  requests cancelled with `AbortController`.

## Interaction to Next Paint

`scripts/inp.mjs` drives real Chrome with the CPU slowed 4× and reads Event Timing entries.

| Interaction | Duration |
|---|---|
| Open options | 192 ms |
| Toggle wheelchair | 32 ms |
| Switch to "Depart at" | 48 ms |
| Type in From | 56 ms |
| Arrow + Enter to pick | 16 ms |
| Tap an example (navigates and plans) | 40 ms |
| Open a route | 0 ms (under one frame) |
| Show stops | 24 ms |
| Language switch | 0 ms |
| First tap: Show map (loads MapLibre) | 40 ms |
| Next tap while the map starts | 40 ms |
| Open a route with the map running | 24 ms |

Worst: **192 ms**, under the 200 ms target. "Open options" is closest to the line.

## Known limits

- Back/forward cache is not used: the pages are dynamic and sent with `no-store`.
- Lab numbers only. Real-user numbers need a deployment and an opt-in measurement, which the
  privacy rules keep off by default.
