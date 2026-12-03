import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resetEnvForTests } from '@/server/env';
import { resetRateLimitsForTests } from '@/server/rate-limit';
import { resetPlanCacheForTests } from '@/providers/digitransit';

// Integration tests for the API routes. fetch is replaced by recorded Digitransit responses
// (tests/fixtures, captured from the live API on 2026-12-03). No network.

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv('DIGITRANSIT_KEY', 'test-key-123456789');
  vi.stubEnv('LOG_LEVEL', 'error');
  resetEnvForTests();
  resetRateLimitsForTests();
  resetPlanCacheForTests();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); resetEnvForTests(); });

const planBody = {
  from: { name: 'Tikkurila', lat: 60.2922, lon: 25.0441 },
  to: { name: 'Kamppi', lat: 60.1696, lon: 24.9334 },
  when: { type: 'depart', at: '2026-12-03T09:00' },
};
const post = (body: unknown, ip = '1.1.1.1') => new Request('http://x/api/plan', { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': ip } });

describe('POST /api/plan', async () => {
  const { POST } = await import('@/app/api/plan/route');

  it('maps a real HSL response into itineraries', async () => {
    fetchMock.mockResolvedValueOnce(json(fixture('digitransit-plan-hsl.json')));
    const res = await POST(post(planBody));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.router).toBe('hsl');
    expect(body.itineraries.length).toBeGreaterThan(0);
    const ride = body.itineraries[0].legs.find((l: { transit: boolean }) => l.transit);
    expect(ride).toMatchObject({ mode: 'RAIL', feed: 'HSL', route: { shortName: 'R' }, realtime: 'scheduled' });
    expect(ride.fares[0]).toMatchObject({ productId: 'HSL:ABC', amount: 4.5, currency: 'EUR', defaultRider: true });
    // Boarding and alighting stops are not listed as stops in between.
    expect(ride.stops.map((s: { name: string }) => s.name)).toEqual(['Pasila']);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('sends the key as a header, the time with the Helsinki offset, and never in the URL', async () => {
    fetchMock.mockResolvedValueOnce(json(fixture('digitransit-plan-hsl.json')));
    await POST(post(planBody));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('https://api.digitransit.fi/routing/v2/hsl/gtfs/v1');
    expect(init.headers['digitransit-subscription-key']).toBe('test-key-123456789');
    expect(JSON.parse(init.body).variables.dateTime).toEqual({ earliestDeparture: '2026-12-03T09:00:00+02:00' });
  });

  it('uses latestArrival for arrive-by searches', async () => {
    fetchMock.mockResolvedValueOnce(json(fixture('digitransit-plan-hsl.json')));
    await POST(post({ ...planBody, when: { type: 'arrive', at: '2026-07-01T18:30' } }));
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).variables.dateTime).toEqual({ latestArrival: '2026-07-01T18:30:00+03:00' });
  });

  it('falls back to the national router when the regional one is out of bounds', async () => {
    const outside = { data: { planConnection: { searchDateTime: null, routingErrors: [{ code: 'OUTSIDE_BOUNDS', description: 'x' }], pageInfo: { startCursor: null, endCursor: null, hasNextPage: false, hasPreviousPage: false }, edges: [] } } };
    fetchMock.mockResolvedValueOnce(json(outside)).mockResolvedValueOnce(json(fixture('digitransit-plan-hsl.json')));
    const body = await (await POST(post(planBody))).json();
    expect(fetchMock.mock.calls.map(c => String(c[0]).split('/')[5])).toEqual(['hsl', 'finland']);
    expect(body.router).toBe('finland');
  });

  it('rejects bad input with 400', async () => {
    const res = await POST(post({ from: { lat: 'x' } }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('BAD_REQUEST');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses places outside Finland and Estonia', async () => {
    const res = await POST(post({ ...planBody, to: { name: 'Berlin', lat: 52.52, lon: 13.4 } }));
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe('OUTSIDE_COVERAGE');
  });

  it('says so when the server has no key', async () => {
    vi.stubEnv('DIGITRANSIT_KEY', '');
    resetEnvForTests();
    const res = await POST(post(planBody));
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe('NO_KEY');
  });

  const empty = (code?: string) => ({ data: { planConnection: { searchDateTime: null, routingErrors: code ? [{ code, description: 'x' }] : [], pageInfo: { startCursor: null, endCursor: null, hasNextPage: false, hasPreviousPage: false }, edges: [] } } });
  const ruralBody = { ...planBody, from: { name: 'Farm', lat: 61.05, lon: 25.95 }, to: { name: 'Lahti', lat: 60.984, lon: 25.656 } };

  it('looks across a whole day, then offers a ride to the nearest stop, before giving up', async () => {
    fetchMock
      .mockResolvedValueOnce(json(empty('NO_TRANSIT_CONNECTION_IN_SEARCH_WINDOW')))
      .mockResolvedValueOnce(json(empty('NO_TRANSIT_CONNECTION_IN_SEARCH_WINDOW')))
      .mockResolvedValueOnce(json(fixture('digitransit-plan-hsl.json')));
    const body = await (await POST(post(ruralBody))).json();
    const vars = fetchMock.mock.calls.map(c => JSON.parse(c[1].body).variables);
    expect(vars[1].searchWindow).toBe('PT24H');
    expect(vars[2].modes.transit).toMatchObject({ access: ['WALK', 'CAR_DROP_OFF'], egress: ['WALK', 'CAR_PICKUP'] });
    expect(vars[2].searchWindow).toBe('PT12H');
    expect(body.itineraries.length).toBeGreaterThan(0);
    // Paging keeps the ride modes.
    if (body.later) expect(body.later.startsWith('ride:')).toBe(true);
  });

  it('treats an empty answer without a reason like an empty search window', async () => {
    fetchMock.mockResolvedValueOnce(json(empty())).mockResolvedValueOnce(json(fixture('digitransit-plan-hsl.json')));
    const body = await (await POST(post(ruralBody))).json();
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body).variables.searchWindow).toBe('PT24H');
    expect(body.itineraries.length).toBeGreaterThan(0);
  });

  it('sets aside wheelchair first when options rule out every route, and says so', async () => {
    const prefs = { fewerChanges: true, lessWalking: false, wheelchair: true, modes: [], bike: 'none', walkSpeed: 'normal' };
    const korso = { ...planBody, from: { name: 'Korso', lat: 60.3633, lon: 25.0328 }, to: { name: 'Möysä', lat: 60.9805, lon: 25.7011 }, prefs };
    fetchMock
      .mockResolvedValueOnce(json(empty('NO_TRANSIT_CONNECTION')))
      .mockResolvedValueOnce(json(fixture('digitransit-plan-hsl.json')));
    const body = await (await POST(post(korso))).json();
    const vars = fetchMock.mock.calls.map(c => JSON.parse(c[1].body).variables);
    expect(vars[0].prefs.accessibility).toEqual({ wheelchair: { enabled: true } });
    expect(vars[1].prefs.accessibility).toBeUndefined();
    expect(vars[1].prefs.transit).toEqual({ transfer: { cost: 600 } }); // fewer changes kept
    expect(body.relaxed).toEqual(['wheelchair']);
    expect(body.itineraries.length).toBeGreaterThan(0);
    if (body.later) expect(body.later.startsWith('x=wheelchair:')).toBe(true);

    // The next page repeats the same relaxed search.
    fetchMock.mockClear();
    fetchMock.mockResolvedValueOnce(json(fixture('digitransit-plan-hsl.json')));
    const page = await (await POST(post({ ...korso, cursor: { value: 'x=wheelchair:abcdefgh', router: 'finland', direction: 'later' } }))).json();
    const pv = JSON.parse(fetchMock.mock.calls[0]![1].body).variables;
    expect(pv.after).toBe('abcdefgh');
    expect(pv.prefs.accessibility).toBeUndefined();
    expect(page.relaxed).toEqual(['wheelchair']);
  });

  it('keeps options when they still give routes', async () => {
    fetchMock.mockResolvedValueOnce(json(fixture('digitransit-plan-hsl.json')));
    const body = await (await POST(post({ ...planBody, prefs: { fewerChanges: false, lessWalking: false, wheelchair: true, modes: [], bike: 'none', walkSpeed: 'normal' } }))).json();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(body.relaxed).toBeUndefined();
  });

  it('answers STALE_PAGE for an empty or unreadable results cursor', async () => {
    const empty1 = await POST(post({ ...planBody, cursor: { value: 'ride:', router: 'finland', direction: 'later' } }));
    expect(empty1.status).toBe(410);
    expect((await empty1.json()).error.code).toBe('STALE_PAGE');
    fetchMock.mockResolvedValueOnce(json({ errors: [{ message: 'Invalid cursor' }] }));
    const bad = await POST(post({ ...planBody, cursor: { value: 'zzzzzzzz', router: 'hsl', direction: 'later' } }));
    expect(bad.status).toBe(410);
    expect((await bad.json()).error.code).toBe('STALE_PAGE');
  });

  it('shares one upstream request between identical searches', async () => {
    fetchMock.mockResolvedValue(json(fixture('digitransit-plan-hsl.json')));
    await Promise.all([POST(post(planBody, '2.2.2.2')), POST(post(planBody, '3.3.3.3'))]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries a 5xx once, then reports the failure', async () => {
    fetchMock.mockResolvedValue(json({ message: 'down' }, 502));
    const res = await POST(post({ ...planBody, from: { name: 'Oulu', lat: 65.01, lon: 25.47 }, to: { name: 'Kemi', lat: 65.73, lon: 24.56 } }));
    expect(fetchMock).toHaveBeenCalledTimes(2); // finland router only, two attempts
    expect(res.status).toBe(502);
  });

  it('rejects malformed upstream data instead of passing it on', async () => {
    fetchMock.mockResolvedValue(json({ data: { planConnection: { edges: 'nope' } } }));
    const res = await POST(post({ ...planBody, from: { name: 'Oulu', lat: 65.01, lon: 25.47 }, to: { name: 'Kemi', lat: 65.73, lon: 24.56 } }));
    expect((await res.json()).error.code).toBe('INVALID_UPSTREAM_DATA');
  });

  it('rate limits per client', async () => {
    fetchMock.mockImplementation(async () => json(fixture('digitransit-plan-hsl.json')));
    const codes: number[] = [];
    for (let i = 0; i < 32; i++) codes.push((await POST(post(planBody, '9.9.9.9'))).status);
    expect(codes.filter(c => c === 429)).toHaveLength(2);
    expect((await POST(post(planBody, '8.8.8.8'))).status).toBe(200);
  });
});

describe('GET /api/departures', async () => {
  const { GET } = await import('@/app/api/departures/route');
  it('returns deduplicated, sorted departures with the data source', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-03T00:00:00+02:00'), toFake: ['Date'] });
    fetchMock.mockResolvedValueOnce(json(fixture('digitransit-nearby-hsl.json')));
    const res = await GET(new Request('http://x/api/departures?lat=60.1707&lon=24.9414&lang=en'));
    const body = await res.json();
    vi.useRealTimers();
    expect(res.status).toBe(200);
    expect(body.source).toBe('HSL');
    const times = body.departures.map((d: { at: number }) => d.at);
    expect(times).toEqual([...times].sort((a: number, b: number) => a - b));
    expect(body.departures[0]).toMatchObject({ mode: 'TRAM', stop: { name: 'Päärautatieasema' } });
  });
  it('validates coordinates', async () => {
    expect((await GET(new Request('http://x/api/departures?lat=abc&lon=1'))).status).toBe(400);
  });
});

describe('GET /api/geocode', async () => {
  const { GET } = await import('@/app/api/geocode/route');
  it('ranks the city above streets that start with the same letters', async () => {
    fetchMock.mockImplementation(async (url: string) => json(fixture(String(url).includes('/search') ? 'geocode-turku-search.json' : 'geocode-turku-autocomplete.json')));
    const res = await GET(new Request('http://x/api/geocode?q=Turku&lang=en'));
    const { places } = await res.json();
    expect(places[0]).toMatchObject({ name: 'Turku' });
    expect(places[0].kind === 'station' || places[0].kind === 'city').toBe(true);
    // Autocomplete alone puts "Turkukuja" streets first; they must not reach the top three.
    expect(places.slice(0, 3).some((p: { name: string }) => p.name.startsWith('Turkukuja'))).toBe(false);
    expect(res.headers.get('cache-control')).toContain('s-maxage=86400');
  });
  it('returns nothing for one letter without calling the API', async () => {
    const res = await GET(new Request('http://x/api/geocode?q=T&lang=en'));
    expect((await res.json()).places).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
