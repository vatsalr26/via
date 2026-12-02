import { describe, expect, it } from 'vitest';
import { searchPlaces } from '@/providers/digitransit/geocode';
import type { Locale } from '@/domain/types';

// Place search against the live Digitransit geocoder, in Finnish, Swedish and English.
// A query passes when one of the first three results lies within `km` of where the place is.
// Reference points are city centres or the stations/landmarks themselves (OpenStreetMap).

type Case = [query: string, lang: Locale, lat: number, lon: number, km: number];

const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

const CASES: Case[] = [
  // Finnish: cities
  ['Helsinki', 'fi', 60.17, 24.94, 8], ['Tampere', 'fi', 61.50, 23.76, 8], ['Turku', 'fi', 60.45, 22.27, 8],
  ['Oulu', 'fi', 65.01, 25.47, 10], ['Jyväskylä', 'fi', 62.24, 25.75, 8], ['Kuopio', 'fi', 62.89, 27.68, 8],
  ['Lahti', 'fi', 60.98, 25.66, 8], ['Rovaniemi', 'fi', 66.50, 25.73, 10], ['Joensuu', 'fi', 62.60, 29.76, 8],
  ['Vaasa', 'fi', 63.10, 21.62, 8], ['Pori', 'fi', 61.48, 21.80, 8], ['Lappeenranta', 'fi', 61.06, 28.19, 8],
  ['Hämeenlinna', 'fi', 61.00, 24.46, 8], ['Kotka', 'fi', 60.47, 26.95, 8], ['Porvoo', 'fi', 60.39, 25.66, 8],
  ['Savonlinna', 'fi', 61.87, 28.88, 10], ['Seinäjoki', 'fi', 62.79, 22.84, 8], ['Kajaani', 'fi', 64.23, 27.73, 8],
  ['Mikkeli', 'fi', 61.69, 27.27, 8], ['Salo', 'fi', 60.38, 23.13, 8],
  // Finnish: stations, areas, addresses, landmarks
  ['Kamppi', 'fi', 60.169, 24.932, 1.5], ['Tikkurila', 'fi', 60.292, 25.044, 2], ['Helsinki-Vantaan lentoasema', 'fi', 60.318, 24.968, 3],
  ['Pasila', 'fi', 60.199, 24.933, 2], ['Itäkeskus', 'fi', 60.210, 25.081, 2], ['Leppävaara', 'fi', 60.219, 24.813, 2],
  ['Mannerheimintie 1', 'fi', 60.168, 24.941, 1], ['Aleksanterinkatu 52', 'fi', 60.169, 24.940, 1], ['Hakaniemi', 'fi', 60.179, 24.951, 1.5],
  ['Otaniemi', 'fi', 60.186, 24.830, 2], ['Tampereen rautatieasema', 'fi', 61.4985, 23.773, 1], ['Kauppatori Turku', 'fi', 60.4517, 22.2667, 1],
  ['Turun satama', 'fi', 60.435, 22.220, 3], ['Oulun rautatieasema', 'fi', 65.011, 25.484, 1], ['Oulun lentoasema', 'fi', 64.930, 25.355, 3],
  ['Kuopion tori', 'fi', 62.892, 27.678, 1.5],
  // Swedish names
  ['Helsingfors', 'sv', 60.17, 24.94, 8], ['Åbo', 'sv', 60.45, 22.27, 8], ['Tammerfors', 'sv', 61.50, 23.76, 8],
  ['Esbo', 'sv', 60.205, 24.655, 10], ['Vanda', 'sv', 60.29, 25.04, 12], ['Borgå', 'sv', 60.39, 25.66, 8],
  ['Uleåborg', 'sv', 65.01, 25.47, 10], ['Vasa', 'sv', 63.10, 21.62, 8], ['Helsingfors centralstation', 'sv', 60.171, 24.941, 1],
  ['Hagnäs', 'sv', 60.179, 24.951, 1.5], ['Dickursby', 'sv', 60.292, 25.044, 2], ['Helsingfors-Vanda flygplats', 'sv', 60.318, 24.968, 3],
  ['Mariehamn', 'sv', 60.10, 19.94, 6], ['Ekenäs', 'sv', 59.975, 23.435, 4], ['Karis', 'sv', 60.07, 23.66, 4],
  // English names and landmarks
  ['Helsinki Airport', 'en', 60.318, 24.968, 3], ['Helsinki Central Station', 'en', 60.171, 24.941, 1], 
  ['Turku Airport', 'en', 60.512, 22.274, 3], ['Suomenlinna', 'en', 60.146, 24.988, 2], ['Senate Square', 'en', 60.169, 24.952, 1],
  ['Tampere Airport', 'en', 61.415, 23.600, 4], ['Oulu', 'en', 65.01, 25.47, 10], ['Rovaniemi Airport', 'en', 66.564, 25.830, 4],
  ['Santa Claus Village', 'en', 66.543, 25.847, 3], ['Central Library Oodi', 'en', 60.174, 24.938, 1],
  // Typing without diacritics, lower case, small typos
  ['Jyvaskyla', 'en', 62.24, 25.75, 8], ['Hameenlinna', 'en', 61.00, 24.46, 8], ['turku', 'en', 60.45, 22.27, 8],
  ['Kampi', 'fi', 60.169, 24.932, 1.5],
];

// Known gap: the geocoder has no Estonian places, so "Tallinn" finds only Finnish streets named
// after it. Recorded in docs/ACCURACY.md; not a ranking problem VIA can fix.
describe(`live place search (${CASES.length} queries)`, () => {
  const failures: string[] = [];
  it.each(CASES)('%s (%s)', async (q, lang, lat, lon, maxKm) => {
    const places = await searchPlaces({ text: q, locale: lang });
    const top = places.slice(0, 3);
    const best = Math.min(...top.map(p => km(p, { lat, lon })));
    if (!(best <= maxKm)) failures.push(`${q} (${lang}): ${top.map(p => `${p.label} [${p.kind}] ${km(p, { lat, lon }).toFixed(1)} km`).join(' | ') || 'no results'}`);
    expect(best, `${q}: ${top.map(p => p.label).join(' | ')}`).toBeLessThanOrEqual(maxKm);
  });
  it('summary', () => { if (failures.length) console.log(`Misses:\n${failures.join('\n')}`); expect(CASES.length).toBeGreaterThanOrEqual(50); });
});
