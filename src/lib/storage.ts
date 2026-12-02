'use client';
import { useSyncExternalStore } from 'react';
import type { Itinerary, Place } from '@/domain/types';
import type { MultiTrip, Prefs, SearchState } from '@/domain/share';

// Everything a signed-out person saves lives on their device, in localStorage.
// Nothing here is sent anywhere. Trips are shared by link: the URL carries the trip itself.

export interface SavedTrip {
  id: string;
  savedAt: string;
  search: Pick<SearchState, 'from' | 'to' | 'when' | 'prefs'>;
  /** The itinerary as planned when saved: readable offline, clearly marked as a saved copy. */
  itinerary: Itinerary;
  router: string;
  source: string;
}
export interface SavedMultiTrip { id: string; savedAt: string; name: string; trip: MultiTrip }
export interface FavStop { id: string; name: string; code?: string; lat: number; lon: number }
export interface SavedPlace extends Place { tag?: 'home' | 'work' }

interface Schema {
  recent: Place[];
  places: SavedPlace[];
  trips: SavedTrip[];
  multi: SavedMultiTrip[];
  stops: FavStop[];
  prefs: Prefs | null;
}

const DEFAULTS: Schema = { recent: [], places: [], trips: [], multi: [], stops: [], prefs: null };
const PREFIX = 'via:v1:';
const listeners = new Set<() => void>();
const cache = new Map<keyof Schema, unknown>();

function read<K extends keyof Schema>(key: K): Schema[K] {
  if (cache.has(key)) return cache.get(key) as Schema[K];
  let v: Schema[K] = DEFAULTS[key];
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PREFIX + key) : null;
    if (raw) v = JSON.parse(raw) as Schema[K];
  } catch { /* corrupt or blocked storage: use defaults */ }
  cache.set(key, v);
  return v;
}

export function write<K extends keyof Schema>(key: K, value: Schema[K]) {
  cache.set(key, value);
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  listeners.forEach(l => l());
}

export const getItem = read;

if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key?.startsWith(PREFIX)) { cache.delete(e.key.slice(PREFIX.length) as keyof Schema); listeners.forEach(l => l()); }
  });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

/** Reactive read of one stored value. Server render uses the default. */
export function useStored<K extends keyof Schema>(key: K): Schema[K] {
  return useSyncExternalStore(subscribe, () => read(key), () => DEFAULTS[key]);
}

const same = (a: Place, b: Place) => Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4 && a.name === b.name;

export function addRecent(p: Place) {
  if (p.kind === 'my-location') return;
  write('recent', [p, ...read('recent').filter(x => !same(x, p))].slice(0, 8));
}

export function toggleFavStop(s: FavStop) {
  const list = read('stops');
  write('stops', list.some(x => x.id === s.id) ? list.filter(x => x.id !== s.id) : [s, ...list].slice(0, 30));
}

export function saveTrip(t: Omit<SavedTrip, 'id' | 'savedAt'>): SavedTrip {
  const entry: SavedTrip = { ...t, id: crypto.randomUUID(), savedAt: new Date().toISOString() };
  write('trips', [entry, ...read('trips').filter(x => x.itinerary.key !== t.itinerary.key)].slice(0, 50));
  return entry;
}

export function removeTrip(id: string) { write('trips', read('trips').filter(t => t.id !== id)); }

/** Sets or clears the Home/Work label on one place, keeping order. Only one place holds each label. */
export function retag(list: SavedPlace[], index: number, tag: '' | 'home' | 'work'): SavedPlace[] {
  return list.map((x, k) => {
    if (k !== index && (!tag || x.tag !== tag)) return x;
    const { tag: _old, ...rest } = x;
    void _old;
    return k === index && tag ? { ...rest, tag } : rest;
  });
}

export function savePlace(p: SavedPlace) {
  const list = read('places').filter(x => !same(x, p) && (!p.tag || x.tag !== p.tag));
  write('places', [p, ...list].slice(0, 30));
}
