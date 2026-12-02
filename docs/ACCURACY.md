# Accuracy

Checked on 2026-12-03 against the live Digitransit API and the official planners
(HSL Reittiopas, Föli Reittiopas, Fintraffic Matka.fi), with real Google Chrome.
Raw data: `docs/accuracy-run.json`. Re-run: `node scripts/accuracy.mjs > docs/accuracy-run.json`
(needs the local server running with the key).

## Trips compared with the official planners (27)

Both planners got the same coordinates (VIA's place search, first result) and the same
departure time. "Official first" is the official planner's first suggestion; VIA passes when
that same ride (line and scheduled departure) is among VIA's results.

| # | Trip | Depart (Helsinki time) | Case | Official planner | Official first | VIA, same ride | Result |
|---|---|---|---|---|---|---|---|
| 1 | Tikkurila rautatieasema → Helsingin päärautatieasema | 2026-12-04 08:00 | commuter rail | HSL | R 08:05 · 08:03–08:19 | R 08:05 · 08:03–08:20 | ✓ ride same, walk ±1 min |
| 2 | Helsinki-Vantaan lentoasema → Kamppi | 2026-12-04 08:00 | airport train + metro | HSL | P 08:12 · 08:03–08:53 | P 08:12 · 08:02–08:53 | ✓ ride same, walk ±1 min |
| 3 | Kamppi → Otaniemi | 2026-12-04 08:00 | metro | HSL | M2 08:04 · 08:02–08:25 | M2 08:04 · 08:02–08:25 | ✓ same |
| 4 | Itäkeskus → Leppävaara | 2026-12-04 08:00 | cross-town | HSL | 54 08:03 · 08:00–08:42 | 54 08:03 · 08:00–08:42 | ✓ same |
| 5 | Kauppatori, Helsinki → Suomenlinna | 2026-12-04 10:00 | ferry | HSL | 19 10:40 · 10:39–10:55 | 19 10:40 · 10:39–10:55 | ✓ same |
| 6 | Hakaniemi → Tapiola | 2026-12-04 08:00 | metro | HSL | M1 08:09 · 08:01–08:29 | M1 08:09 · 08:01–08:29 | ✓ same |
| 7 | Myyrmäki → Helsinki-Vantaan lentoasema | 2026-12-04 08:00 | ring rail | HSL | P 08:05 · 08:04–08:29 | P 08:05 · 08:04–08:30 | ✓ ride same, walk ±1 min |
| 8 | Kerava → Pasila | 2026-12-04 08:00 | zone D | HSL | R 08:06 · 08:04–08:26 | R 08:06 · 08:04–08:26 | ✓ same |
| 9 | Kauppatori, Turku → Turun lentoasema | 2026-12-04 08:00 | Föli bus | Föli | 1 08:03 · 08:02–08:26 | 1 08:03 · 08:02–08:26 | ✓ same |
| 10 | Turun rautatieasema → Turun satama | 2026-12-04 08:00 | Föli bus | Föli | 220 08:11 · 08:00–08:28 | 220 08:11 · 08:00–08:28 | ✓ same |
| 11 | Kauppatori, Turku → Kaarina | 2026-12-04 08:00 | Föli regional | Föli | 801 08:19 · 08:13–08:41 | 801 08:19 · 08:13–08:41 | ✓ same |
| 12 | Helsinki → Tampere | 2026-12-04 08:00 | long-distance rail | Fintraffic | IC 23 08:20 · 08:16–09:59 | IC 23 08:20 · 08:16–09:59 | ✓ same |
| 13 | Tampere → Turku | 2026-12-04 08:00 | rail or coach | Fintraffic | IC 910 09:10 · 09:08–10:54 | IC 910 09:10 · 09:08–10:54 | ✓ same |
| 14 | Helsinki → Oulu | 2026-12-04 08:00 | long-distance rail | Fintraffic | IC 23 08:20 · 08:16–14:25 | IC 23 08:20 · 08:16–14:25 | ✓ same |
| 15 | Turku → Helsinki | 2026-12-04 08:00 | rail or coach | Fintraffic | 3000B 08:30 · 08:18–10:36 | 3000B 08:30 · 08:18–10:36 | ✓ same |
| 16 | Tampereen rautatieasema → Hervanta | 2026-12-04 08:00 | Tampere tram | Fintraffic | 3 08:04 · 08:02–08:24 | 3 08:04 · 08:02–08:24 | ✓ same |
| 17 | Oulun rautatieasema → Oulun lentoasema | 2026-12-04 08:00 | Oulu bus | Fintraffic | 63 08:06 · 08:03–08:37 | 63 08:06 · 08:03–08:37 | ✓ same |
| 18 | Jyväskylä → Kuopio | 2026-12-04 08:00 | regional | Fintraffic | 3004 10:00 · 09:56–11:58 | 3004 10:00 · 09:56–11:58 | ✓ same |
| 19 | Helsinki → Rovaniemi | 2026-12-04 08:00 | long-distance | Fintraffic | IC 23 08:20 · 08:16–16:49 | IC 23 08:20 · 08:16–16:49 | ✓ same |
| 20 | Lahti → Porvoo | 2026-12-04 08:00 | coach | Fintraffic | IC 62 08:50 · 08:48–10:58 | IC 62 08:50 · 08:48–10:58 | ✓ same |
| 21 | Helsinki → Hanko | 2026-12-04 08:00 | rail with change | Fintraffic | IC 945 08:35 · 08:31–10:30 | IC 945 08:35 · 08:31–10:30 | ✓ same |
| 22 | Vaasa → Seinäjoki | 2026-12-04 08:00 | regional rail | Fintraffic | S 440 08:20 · 08:18–09:16 | S 440 08:20 · 08:18–09:16 | ✓ same |
| 23 | Joensuu → Savonlinna | 2026-12-04 08:00 | coach | Fintraffic | IC 6 09:00 · 08:56–11:19 | IC 6 09:00 · 08:56–11:19 | ✓ same |
| 24 | Tikkurila rautatieasema → Helsingin päärautatieasema | 2026-12-05 00:30 | after midnight | HSL | R 00:35 · 00:33–00:49 | R 00:35 · 00:33–00:50 | ✓ ride same, walk ±1 min |
| 25 | Helsinki → Tampere | 2026-12-06 23:00 | Sunday night, arrives after midnight | Fintraffic | R 23:40 · 23:36–01:55 | R 23:40 · 23:36–01:55 | ✓ same |
| 26 | Helsinki → Turku | 2026-12-24 12:00 | Christmas Eve | Fintraffic | OB1 12:15 · 12:06–14:26 | OB1 12:15 · 12:06–14:26 | ✓ same |
| 27 | Kamppi → Itäkeskus | 2026-12-25 10:00 | Christmas Day | HSL | M2 11:20 · 11:19–11:40 | M2 11:20 · 11:18–11:40 | ✓ ride same, walk ±1 min |

**Result: 27 of 27.** Every official first suggestion is in VIA's results, with the same line
and departure. In 22 the start and end times are identical. In 5 they differ by one minute
in the walk at either end; the rides are identical.

- **Walking speed.** VIA first used 1.25 m/s; the official planners use 1.2 m/s. VIA's
  "normal" is now 1.2 m/s, which removed most differences. The remaining one-minute gaps come
  from the walk to or from the exact point, and from rounding seconds to minutes.
- **Near-duplicates.** On some trips the router returns two options on the same train that
  differ only at the end: walk 13 minutes, or ride one metro stop and arrive 30 s sooner. The
  official planner shows one. VIA now keeps one of each such pair (same first ride, arrivals
  within 2 minutes): the one with fewer changes, or less walking if the person chose that
  option. This rule was added after this run, so the airport row above shows the metro
  variant; Checked again after the change: VIA now lists P 08:12 arriving 08:54 (walk at the end),
  then the I train at 08:14, like the official planner's list.

## Special cases

| Case | How VIA handles it | Checked |
|---|---|---|
| After midnight | Times are kept as full date-times, so a 00:35 train after a 23:00 search shows as the next day ("+1"). Departures that run past midnight are merged when the live copy carries the next service day. | Trips 24 and 25 match the official planner; unit tests for departure merging. |
| Daylight saving time | Local times are converted with the Helsinki offset of that date; the spring gap moves forward and the autumn overlap uses the first occurrence. | Unit tests (`src/domain/time.test.ts`). |
| Holidays | Holiday timetables come from the operators' data. Christmas Eve and Christmas Day searches match the official planners. When a date is beyond the published timetables, VIA says so ("There is no timetable data for this date yet"). | Trips 26 and 27. |
| Duplicates | Itineraries: near-duplicate rule above. Departures: the same trip from the scheduled and the live copy is merged. | Unit tests. |
| Walk-only | When walking beats transit the router says so; VIA shows the walk and says "Walking is quicker than public transport here." | Checked live: Kamppi → Narinkka (250 m) returns one walk with the router's "walking is better" flag. |
| Outside coverage | Places outside Finland and Estonia get "VIA covers Finland, and connections to Estonia." | Checked live: Stockholm → Helsinki returns OUTSIDE_COVERAGE, which the UI shows as this message. |

## Fares

VIA shows a price only when every ride has exactly one standard adult fare in the data and the
currencies match; otherwise it says "Fare: check with operator".

| Trip | VIA (from fare data) | HSL price list, adult single, from 2 June 2026 | Result |
|---|---|---|---|
| Kamppi → Otaniemi | AB €3.30 | AB €3.30 (app) | ✓ |
| Tikkurila → Helsinki | ABC €4.50 | ABC €4.50 (app) | ✓ |
| Kerava → Pasila | ABCD €5.00 | ABCD €5.00 (app) | ✓ |

HSL's machines and contactless cards cost more (€3.50 / €4.80 / €5.30), so the ticket card now
says the price can depend on how you buy. Föli, Nysse and other Waltti areas and VR publish no
fares in the Digitransit data, so VIA shows "Fare: check with operator" with a verified link to
the operator's ticket page.

## Place search

`tests/live/geocode.live.test.ts`: 65 queries in Finnish, Swedish and English (cities,
stations, addresses, landmarks, Swedish and English names, missing diacritics, a typo). A query
passes when one of the first three results is within a set distance of the real place.
**65 of 65 pass.**

- "Senate Square" and "Central Library Oodi" are not in the geocoding data in English. VIA maps
  them to "Senaatintori" and "Oodi" (a short, checked list in `src/domain/geocode-rank.ts`).
- **Known gap:** the geocoder has no Estonian places. "Tallinn" finds only Finnish streets named
  after it. Routing to Estonia works from a picked point, but place search can't find it. VIA
  shows "No places found" with a hint; adding an Estonian geocoder is a possible next step.
