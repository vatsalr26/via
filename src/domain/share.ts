import type { Locale, Place, TransitModeChoice } from './types';
import { TRANSIT_MODES } from './types';

// Search state <-> URL. Shared links carry the search, not a snapshot of results, so the
// person opening the link always gets fresh, live times.

export type When = { type: 'now' } | { type: 'depart' | 'arrive'; at: string };

export interface Prefs {
  fewerChanges: boolean;
  lessWalking: boolean;
  wheelchair: boolean;
  modes: TransitModeChoice[];
  bike: 'none' | 'own' | 'citybike';
  walkSpeed: 'slow' | 'normal' | 'fast';
}

export const DEFAULT_PREFS: Prefs = { fewerChanges: false, lessWalking: false, wheelchair: false, modes: [], bike: 'none', walkSpeed: 'normal' };

export interface SearchState { from: Place | null; to: Place | null; when: When; prefs: Prefs }

// lat,lon,kind,stopId,name — the name goes last because it may contain commas.
const enc = (p: Place) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)},${p.kind},${p.stopId ?? ''},${p.name}`;

function dec(v: string | null): Place | null {
  if (!v) return null;
  const [lat, lon, kind, stopId, ...rest] = v.split(',');
  const name = rest.join(',').trim();
  const la = Number(lat), lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180 || !name) return null;
  const k = (kind ?? 'other') as Place['kind'];
  return { lat: la, lon: lo, kind: k, name: name.slice(0, 120), label: name.slice(0, 120), stopId: stopId || undefined };
}

export function searchToParams(s: SearchState): URLSearchParams {
  const q = new URLSearchParams();
  if (s.from) q.set('from', enc(s.from));
  if (s.to) q.set('to', enc(s.to));
  if (s.when.type !== 'now') q.set(s.when.type, s.when.at);
  const p = s.prefs;
  const flags = [p.fewerChanges && 'c', p.lessWalking && 'w', p.wheelchair && 'a'].filter(Boolean).join('');
  if (flags) q.set('o', flags);
  if (p.modes.length) q.set('m', p.modes.join('.'));
  if (p.bike !== 'none') q.set('b', p.bike);
  if (p.walkSpeed !== 'normal') q.set('ws', p.walkSpeed);
  return q;
}

const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function paramsToSearch(q: URLSearchParams, fallbackPrefs: Prefs = DEFAULT_PREFS): SearchState {
  const at = q.get('depart') ?? q.get('arrive');
  const when: When = at && LOCAL.test(at) ? { type: q.has('depart') ? 'depart' : 'arrive', at } : { type: 'now' };
  const o = q.get('o') ?? '';
  const hasPrefs = ['o', 'm', 'b', 'ws'].some(k => q.has(k));
  const modes = (q.get('m') ?? '').split('.').filter((m): m is TransitModeChoice => (TRANSIT_MODES as readonly string[]).includes(m));
  const bike = q.get('b');
  const ws = q.get('ws');
  return {
    from: dec(q.get('from')),
    to: dec(q.get('to')),
    when,
    prefs: hasPrefs ? {
      fewerChanges: o.includes('c'),
      lessWalking: o.includes('w'),
      wheelchair: o.includes('a'),
      modes,
      bike: bike === 'own' || bike === 'citybike' ? bike : 'none',
      walkSpeed: ws === 'slow' || ws === 'fast' ? ws : 'normal',
    } : fallbackPrefs,
  };
}

// ---- multi-city trips ----

export interface TripStop { place: Place; /** Travel day to the next stop, YYYY-MM-DD. */ day?: string; /** Earliest departure, HH:mm. */ after?: string }
export interface MultiTrip { stops: TripStop[]; lang?: Locale }

/** Compact, URL-safe encoding for a multi-city plan. */
export function encodeTrip(t: MultiTrip): string {
  const rows = t.stops.map(s => [enc(s.place), s.day ?? '', s.after ?? ''].join('|'));
  return base64url(rows.join('\n'));
}

export function decodeTrip(v: string | null): MultiTrip | null {
  if (!v || v.length > 6000) return null;
  try {
    const rows = unbase64url(v).split('\n');
    const stops = rows.flatMap(r => {
      const [p, day, after] = r.split('|');
      const place = dec(p ?? null);
      if (!place) return [];
      return [{ place, day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined, after: after && /^\d{2}:\d{2}$/.test(after) ? after : undefined }];
    });
    return stops.length ? { stops: stops.slice(0, 12) } : null;
  } catch { return null; }
}

function base64url(s: string) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unbase64url(s: string) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
