// Compares VIA's results with the official journey planners for the same places and time.
// Usage: node scripts/accuracy.mjs [viaBaseUrl] > docs/accuracy-run.json
// Needs a running VIA server (which holds the Digitransit key) and Google Chrome.
import { chromium } from '@playwright/test';

const VIA = process.argv[2] ?? 'http://localhost:3000';
const OFFICIAL = { hsl: 'https://reittiopas.hsl.fi', foli: 'https://reittiopas.foli.fi', matka: 'https://opas.matka.fi' };

// [from, to, local time (Helsinki), official planner, note]
const TRIPS = [
  ['Tikkurila rautatieasema', 'Helsingin päärautatieasema', '2026-12-04T08:00', 'hsl', 'commuter rail'],
  ['Helsinki-Vantaan lentoasema', 'Kamppi', '2026-12-04T08:00', 'hsl', 'airport train + metro'],
  ['Kamppi', 'Otaniemi', '2026-12-04T08:00', 'hsl', 'metro'],
  ['Itäkeskus', 'Leppävaara', '2026-12-04T08:00', 'hsl', 'cross-town'],
  ['Kauppatori, Helsinki', 'Suomenlinna', '2026-12-04T10:00', 'hsl', 'ferry'],
  ['Hakaniemi', 'Tapiola', '2026-12-04T08:00', 'hsl', 'metro'],
  ['Myyrmäki', 'Helsinki-Vantaan lentoasema', '2026-12-04T08:00', 'hsl', 'ring rail'],
  ['Kerava', 'Pasila', '2026-12-04T08:00', 'hsl', 'zone D'],
  ['Kauppatori, Turku', 'Turun lentoasema', '2026-12-04T08:00', 'foli', 'Föli bus'],
  ['Turun rautatieasema', 'Turun satama', '2026-12-04T08:00', 'foli', 'Föli bus'],
  ['Kauppatori, Turku', 'Kaarina', '2026-12-04T08:00', 'foli', 'Föli regional'],
  ['Helsinki', 'Tampere', '2026-12-04T08:00', 'matka', 'long-distance rail'],
  ['Tampere', 'Turku', '2026-12-04T08:00', 'matka', 'rail or coach'],
  ['Helsinki', 'Oulu', '2026-12-04T08:00', 'matka', 'long-distance rail'],
  ['Turku', 'Helsinki', '2026-12-04T08:00', 'matka', 'rail or coach'],
  ['Tampereen rautatieasema', 'Hervanta', '2026-12-04T08:00', 'matka', 'Tampere tram'],
  ['Oulun rautatieasema', 'Oulun lentoasema', '2026-12-04T08:00', 'matka', 'Oulu bus'],
  ['Jyväskylä', 'Kuopio', '2026-12-04T08:00', 'matka', 'regional'],
  ['Helsinki', 'Rovaniemi', '2026-12-04T08:00', 'matka', 'long-distance'],
  ['Lahti', 'Porvoo', '2026-12-04T08:00', 'matka', 'coach'],
  ['Helsinki', 'Hanko', '2026-12-04T08:00', 'matka', 'rail with change'],
  ['Vaasa', 'Seinäjoki', '2026-12-04T08:00', 'matka', 'regional rail'],
  ['Joensuu', 'Savonlinna', '2026-12-04T08:00', 'matka', 'coach'],
  ['Tikkurila rautatieasema', 'Helsingin päärautatieasema', '2026-12-05T00:30', 'hsl', 'after midnight'],
  ['Helsinki', 'Tampere', '2026-12-06T23:00', 'matka', 'Sunday night, arrives after midnight'],
  ['Helsinki', 'Turku', '2026-12-24T12:00', 'matka', 'Christmas Eve'],
  ['Kamppi', 'Itäkeskus', '2026-12-25T10:00', 'hsl', 'Christmas Day'],
];

const hhmm = iso => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit' });
const offset = local => { // Helsinki offset for a local time in Dec (EET, +02:00).
  const d = new Date(`${local}:00Z`); return new Date(d.getTime() - 2 * 3600_000);
};

async function geocode(q) {
  const r = await fetch(`${VIA}/api/geocode?q=${encodeURIComponent(q)}&lang=fi`).then(r => r.json());
  const p = r.places?.[0];
  if (!p) throw new Error(`no place for ${q}`);
  return p;
}

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await (await browser.newContext({ locale: 'fi-FI', timezoneId: 'Europe/Helsinki', viewport: { width: 1280, height: 900 } })).newPage();
const out = [];
for (const [fromQ, toQ, at, planner, note] of TRIPS) {
  const row = { from: fromQ, to: toQ, at, planner, note };
  try {
    const [from, to] = [await geocode(fromQ), await geocode(toQ)];
    row.fromLabel = from.label; row.toLabel = to.label;
    const plan = await fetch(`${VIA}/api/plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
      from: { lat: from.lat, lon: from.lon, name: from.name }, to: { lat: to.lat, lon: to.lon, name: to.name }, when: { type: 'depart', at }, lang: 'fi' }) }).then(r => r.json());
    row.viaRouter = plan.router;
    row.via = (plan.itineraries ?? []).map(it => {
      const ride = it.legs.find(l => l.transit);
      return { start: hhmm(it.start), end: hhmm(it.end), ride: ride ? `${ride.route?.shortName ?? ride.mode} ${hhmm(ride.start.scheduled)}` : 'walk' };
    });
    row.viaIssues = plan.issues ?? plan.error;
    const t = Math.floor(offset(at).getTime() / 1000);
    const url = `${OFFICIAL[planner]}/reitti/${encodeURIComponent(`${from.name}::${from.lat},${from.lon}`)}/${encodeURIComponent(`${to.name}::${to.lat},${to.lon}`)}?time=${t}&arriveBy=false`;
    row.officialUrl = url;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => /Reittiehdotus 1 |Reittiehdotuksia ei löytynyt|Ei reittiehdotuksia|ei löytynyt/i.test(document.body.innerText), null, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const text = await page.evaluate(() => document.body.innerText);
    row.official = [...text.matchAll(/Reittiehdotus \d+ Lähtö (?:\S+ \S+ )?kello (\d\d:\d\d)\. Perillä (?:\S+ \S+ )?kello (\d\d:\d\d)\.(?: \S+ (.+?) lähtee .*? kello (\d\d:\d\d))?/g)]
      .map(m => ({ start: m[1], end: m[2], ride: m[3] ? `${m[3]} ${m[4]}` : 'walk' }));
    if (!row.official.length) row.officialText = text.slice(0, 400);
  } catch (e) { row.error = String(e.message ?? e); }
  const o1 = row.official?.[0];
  row.match = !!o1 && !!row.via?.some(v => v.ride === o1.ride || (v.start === o1.start && v.end === o1.end));
  row.sameFirst = !!o1 && !!row.via?.[0] && (row.via[0].ride === o1.ride || (row.via[0].start === o1.start && row.via[0].end === o1.end));
  console.error(`${row.match ? 'MATCH' : 'DIFF '} ${fromQ} → ${toQ} ${at} | VIA ${JSON.stringify(row.via?.slice(0, 2))} | official ${JSON.stringify(row.official?.slice(0, 2))}${row.error ? ' | ' + row.error : ''}`);
  out.push(row);
  await new Promise(r => setTimeout(r, 2500)); // stay well inside VIA's 30 plans/min limit
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
