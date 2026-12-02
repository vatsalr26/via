# VIA — first look (Finland route planner)

1. Get a free key: https://portal-api.digitransit.fi (register, subscribe to the Digitransit APIs, copy the key from Profile).
2. `cp .env.example .env.local` and paste the key after `DIGITRANSIT_KEY=`.
3. `npm install && npm run dev`, then open http://localhost:3000

Vercel: import the repo (or run `npx vercel`), add `DIGITRANSIT_KEY` as an environment variable, deploy.

Data: Digitransit (routing, geocoding), OpenStreetMap tiles (fine for a demo; switch tile provider before real traffic).
Fares show only when Digitransit returns them. No ticketing.
