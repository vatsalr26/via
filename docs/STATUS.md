# Rebuild status

Updated as work goes. Items marked **Decision** need the owner; **Blocked** cannot be finished
from here.

## Blocked or needing a decision

| Item | Why | What is needed |
|---|---|---|
| Privacy page: who runs VIA | GDPR needs the controller's name and a contact. I did not invent one. | **Decision:** name and contact email to add to the Privacy page. |
| Supabase and Vercel | Paused by the owner (2026-12-03): nothing is created, connected or deployed. Supabase code, migrations and the dependency were removed; saved items stay in the browser and sharing works by URL. | Nothing until the owner decides otherwise. (Earlier note: Vercel's GitHub app has no access to `vatsalr26/via`.) |
| Global rate limit | The limiter is per server instance. A shared store (Upstash/Vercel KV) costs money. | **Decision** before a public launch. |
| Disk space | The Mac has about 0.5 GB free; builds and screenshots are kept small. Large caches belong to other apps (Adobe 22 GB, pip 2.2 GB, Spotify 1.5 GB), so I did not touch them. | Free some space when convenient. |

## Deviations from V4

- Map attribution: the owner asked to remove the (i) button from the map for now (2026-12-03). The
  required credits (OpenFreeMap, OpenMapTiles, OpenStreetMap contributors) stay in the footer
  under the map panel on every page and on the About page. Check this is enough before launch.
- Colour theme: Auto, Light or Dark from the top bar (cookie `via-theme`), extending V4.

- Map labels use Noto Sans Bold: OpenFreeMap's glyph server has no Hanken Grotesk.
- Dark mode is an extension of V4 (V4 defines light only). Contrast is tested in both.
- Extra mode colours (tram, metro, bike, plane) extend V4's bus/train/ferry with the same depth
  and 4.5:1 contrast for white text.
