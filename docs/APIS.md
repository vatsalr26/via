# External APIs and terms

Checked 2026-12-03 from the providers' own pages. Recheck before launch; Digitransit says it "can change the API without prior notice".

## Digitransit (routing, geocoding)

- Docs: https://digitransit.fi/en/developers/ · Terms: https://digitransit.fi/en/developers/apis/7-terms-of-use/ · Keys: https://portal-api.digitransit.fi
- Routing v2 GraphQL, POST only, `content-type: application/json`:
  - `https://api.digitransit.fi/routing/v2/hsl/gtfs/v1` (Helsinki region)
  - `https://api.digitransit.fi/routing/v2/waltti/gtfs/v1` (Waltti cities)
  - `https://api.digitransit.fi/routing/v2/finland/gtfs/v1` (Finland and Estonia)
  - `https://api.digitransit.fi/routing/v2/varely/gtfs/v1` (Southwest Finland)
- Key: header (or URL parameter) `digitransit-subscription-key`. VIA sends it only from the server, as a header.
- Limits: rate and quota limits have been enforced since 31 Jan 2024 "to restrict misuse"; no numbers are published; blocked calls get HTTP 403. For bulk jobs, wait 0.5–1 s between requests.
- Licence: CC BY 4.0; attribution "© Digitransit" with the date the data was received. OpenStreetMap-derived geographic and address data is ODbL. City bike station data belongs to City Bike Finland.
- Routing v1 was removed on 3 Apr 2025. Deprecated fields VIA avoids: `Leg.realtimeState` (now `tripOnServiceDate.realTimeTripState`), `Leg.intermediatePlaces` (now `stopCalls`), `Itinerary.fares` (now `Leg.fareProducts`).
- Schema: introspected live by `scripts/fetch-schema.mjs` into `src/providers/digitransit/schema.graphql`.
- Geocoding: `GET https://api.digitransit.fi/geocoding/v1/search` and `/autocomplete` (Pelias). Parameters: `text`, `size` (search only), `lang` = `fi` | `sv` | `en` (default `fi`), `focus.point.lat/lon`, `boundary.rect.*`, `boundary.circle.*` (search only), `layers` (address, venue, street, stop, station, bikestation, neighbourhood, localadmin, region), `sources` (oa, osm, nlsfi, gtfs<feed>, citybikes<network>). Autocomplete handles partial text; search ranks full names better. Digitransit notes it is not a translation service and some places have no Swedish name.

## OpenFreeMap (base map)

- https://openfreemap.org/ · ToS: https://openfreemap.org/tos/ (updated 24 Nov 2026)
- Free, commercial use allowed, no key, no request limits, no SLA, "may discontinue at any time without notice".
- Attribution: "OpenFreeMap © OpenMapTiles Data from OpenStreetMap" (OpenFreeMap part optional).
- Schema: unmodified OpenMapTiles. TileJSON `https://tiles.openfreemap.org/planet`; glyphs `https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf`.
- Why not tile.openstreetmap.org: the OSMF tile policy (https://operations.osmfoundation.org/policies/tiles/) says access can be withdrawn without notice, warns commercial services in particular, and forbids offline use.

## Live vehicles

- HSL HFP: `wss://mqtt.hsl.fi:443/`, topic `/hfp/v2/journey/ongoing/vp/<mode>/<operator>/<vehicle>/<route_id>/<direction>/...`, payload `{ "VP": { desi, dir, veh, tst, lat, long, hdg, dl, route, ... } }`. Docs: https://digitransit.fi/en/developers/apis/5-realtime-api/vehicle-positions/high-frequency-positioning/ . No key stated. hsl.fi's open-data page refused automated reading (HTTP 403), so HSL's own licence wording is still to be confirmed by a person.
- Föli (Turku): `http://data.foli.fi/siri/vm`, free without registration, CC BY 4.0. Credit (translated): "Source: Turku region public transport operating and timetable data. Data owner: Turku City Public Transport Office. Downloaded from http://data.foli.fi/ under CC BY 4.0." Poll every 3 s at most; the response is large, so VIA proxies and filters it server-side.
- Other Waltti cities publish GTFS-RT vehicle positions through `mqtt.digitransit.fi` (protobuf). Not used yet.

## Supabase

Not used. The owner paused Supabase on 2026-12-03; saved items stay in the browser.
