import type { LatLon, Place, PlaceKind } from './types';

/** Minimal view of a Pelias GeoJSON feature. */
export interface GeoFeature {
  lon: number;
  lat: number;
  name: string;
  label?: string;
  layer: string;
  source?: string;
  id?: string;
  locality?: string;
  localadmin?: string;
  neighbourhood?: string;
  confidence?: number;
}

export interface RankInput {
  text: string;
  /** Results of /search, in API order. */
  search: GeoFeature[];
  /** Results of /autocomplete, in API order. */
  autocomplete: GeoFeature[];
  focus?: LatLon;
  limit?: number;
}

/** Lower case, accents kept apart from base letters so "ä" ~ "a" for matching. */
export const norm = (s: string) => s.toLocaleLowerCase('fi').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const AIRPORT = /\b(lentoasema|lentoaseman|airport|flygplats|flygplatsen|lentokentta|lentoterminaali)\b/;

export function kindOf(f: GeoFeature): PlaceKind {
  const n = norm(f.name);
  switch (f.layer) {
    case 'localadmin': case 'locality': case 'region': case 'county': return 'city';
    case 'neighbourhood': return 'area';
    case 'station': return AIRPORT.test(n) ? 'airport' : 'station';
    case 'stop': return 'stop';
    case 'venue': return AIRPORT.test(n) ? 'airport' : 'venue';
    case 'street': return 'street';
    case 'address': return 'address';
    case 'bikestation': return 'bikestation';
    default: return 'other';
  }
}

const KIND_WEIGHT: Record<PlaceKind, number> = {
  city: 7, airport: 6, station: 6, area: 4, stop: 3, venue: 2.5, street: 1.5, address: 1, bikestation: -3, 'my-location': 0, other: 0,
};

function distanceKm(a: LatLon, b: LatLon) {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}

function textScore(query: string, f: GeoFeature) {
  const q = norm(query), n = norm(f.name);
  if (!q) return 0;
  if (n === q) return 10;
  // "Tampere asema" vs "Tampere, linja-autoasema": every query word is a prefix of a name word.
  const nameWords = n.split(' '), qWords = q.split(' ');
  const allPrefix = qWords.every(w => nameWords.some(nw => nw.startsWith(w) || nw.endsWith(w)));
  if (n.startsWith(q)) return allPrefix ? 7 : 5;
  if (allPrefix) return 5;
  if (n.includes(q)) return 3;
  // Query names the locality ("Turku" for a place in Turku) without naming the place.
  const loc = norm(f.locality ?? f.localadmin ?? '');
  if (loc && qWords.some(w => loc.startsWith(w))) return 1;
  return 0;
}

/** Place-search ranking: combine both endpoints, score, then collapse duplicates. */
export function rankPlaces({ text, search, autocomplete, focus, limit = 8 }: RankInput): Place[] {
  const scored = new Map<string, { f: GeoFeature; score: number }>();
  const partial = norm(text).length < 4;
  const add = (list: GeoFeature[], weight: number) => list.forEach((f, i) => {
    const kind = kindOf(f);
    let score = weight * (1 - i / Math.max(list.length, 10)) * 4;
    score += (f.confidence ?? 0.8) * 4;
    score += KIND_WEIGHT[kind];
    score += textScore(text, f);
    // Rail stations and city-level places from the national data beat duplicated bus stops.
    if (f.source === 'gtfsdigitraffic' && f.layer === 'station') score += 1.5;
    if (focus) {
      const km = distanceKm(focus, f);
      score += km < 15 ? 1.5 : km < 60 ? 0.5 : 0;
    }
    const key = f.id ?? `${f.layer}:${f.lat.toFixed(5)},${f.lon.toFixed(5)}`;
    const prev = scored.get(key);
    if (!prev || prev.score < score) scored.set(key, { f, score: prev ? Math.max(prev.score, score) + 0.5 : score });
  });
  add(search, partial ? 0.7 : 1);
  add(autocomplete, partial ? 1 : 0.6);

  const ranked = [...scored.values()].sort((a, b) => b.score - a.score);

  // Collapse near-duplicates: same name, same group of kinds, within 400 m.
  const out: { place: Place; score: number }[] = [];
  for (const { f, score } of ranked) {
    const kind = kindOf(f);
    const group = kind === 'stop' || kind === 'station' ? 'transit' : kind;
    const dup = out.find(o => norm(o.place.name) === norm(f.name)
      && ((o.place.kind === 'stop' || o.place.kind === 'station' ? 'transit' : o.place.kind) === group || o.place.kind === 'airport')
      && distanceKm(o.place, f) < 0.4);
    if (dup) continue;
    const area = f.locality ?? f.localadmin;
    out.push({
      score,
      place: {
        name: f.name,
        label: f.label ?? (area && !norm(f.name).includes(norm(area)) ? `${f.name}, ${area}` : f.name),
        kind,
        area: area && norm(area) !== norm(f.name) ? area : undefined,
        lat: f.lat,
        lon: f.lon,
        id: f.id,
        stopId: f.layer === 'stop' || f.layer === 'station' ? gtfsIdFromPelias(f.id) : undefined,
      },
    });
    if (out.length >= limit) break;
  }
  return out.map(o => o.place);
}

/** Pelias ids look like "GTFS:HSL:1020453#H0301" or "GTFS:HSL:1000003". */
export function gtfsIdFromPelias(id: string | undefined): string | undefined {
  const m = id && /^GTFS:([^#]+)/.exec(id);
  return m ? m[1] : undefined;
}

/**
 * English names that the geocoding data lacks, mapped to the names it has. Checked against
 * the live geocoder on 2026-12-03; most landmarks (Market Square, Rock Church, Olympic
 * Stadium) already have English names and are not listed.
 */
const ALIASES: [RegExp, string][] = [
  [/\bsenate square\b/i, 'Senaatintori'],
  [/\b(helsinki )?central library( oodi)?\b/i, 'Oodi'],
];
export const aliasQuery = (text: string) => ALIASES.reduce((t, [re, to]) => t.replace(re, to), text);
