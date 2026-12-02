# Rebuild status

Updated as work goes. Items marked **Decision** need the owner; **Blocked** cannot be finished
from here.

## Blocked or needing a decision

| Item | Why | What is needed |
|---|---|---|
| Supabase project | Creating one needs a login (and picks a region, which matters for privacy). The migration and client code are ready. | **Decision + login:** create a project (EU region recommended), run `supabase/migrations`, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Until then the Account page says accounts are not available, and everything else works. |
| Privacy page: who runs VIA | GDPR needs the controller's name and a contact. I did not invent one. | **Decision:** name and contact email to add to the Privacy page. |
| Vercel Git connection | Vercel's GitHub app has no access to `vatsalr26/via` ("Failed to connect"). | **Login:** grant the Vercel GitHub app access to the repo. Deployment waits for your OK anyway. |
| Global rate limit | The limiter is per server instance. A shared store (Upstash/Vercel KV) costs money. | **Decision** before a public launch. |
| Disk space | The Mac has about 0.5 GB free; builds and screenshots are kept small. Large caches belong to other apps (Adobe 22 GB, pip 2.2 GB, Spotify 1.5 GB), so I did not touch them. | Free some space when convenient. |

## Deviations from V4

- Map labels use Noto Sans Bold: OpenFreeMap's glyph server has no Hanken Grotesk.
- Dark mode is an extension of V4 (V4 defines light only). Contrast is tested in both.
- Extra mode colours (tram, metro, bike, plane) extend V4's bus/train/ferry with the same depth
  and 4.5:1 contrast for white text.
