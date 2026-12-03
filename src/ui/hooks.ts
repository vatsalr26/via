'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { LatLon } from '@/domain/types';

/** Current time, updated every `ms` (aligned to the clock) so countdowns stay right. */
export function useNow(ms = 15_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => { setNow(Date.now()); t = setTimeout(tick, ms - (Date.now() % ms)); };
    t = setTimeout(tick, ms - (Date.now() % ms));
    return () => clearTimeout(t);
  }, [ms]);
  return now;
}

const onlineSub = (l: () => void) => { window.addEventListener('online', l); window.addEventListener('offline', l); return () => { window.removeEventListener('online', l); window.removeEventListener('offline', l); }; };
export const useOnline = () => useSyncExternalStore(onlineSub, () => navigator.onLine, () => true);

export function useMedia(query: string, server = false) {
  return useSyncExternalStore(
    l => { const m = window.matchMedia(query); m.addEventListener('change', l); return () => m.removeEventListener('change', l); },
    () => window.matchMedia(query).matches,
    () => server,
  );
}
const noSub = () => () => {};
/** False during the server render and hydration, true after. Use it to read device-only state without hydration mismatches. */
export const useHydrated = () => useSyncExternalStore(noSub, () => true, () => false);
export const useReducedMotion = () => useMedia('(prefers-reduced-motion: reduce)');
export const useDesktop = () => useMedia('(min-width: 900px)');

export function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export type GeoState = { status: 'idle' } | { status: 'locating' } | { status: 'ok'; pos: LatLon; accuracy: number } | { status: 'denied' } | { status: 'unavailable' };

/** One-shot location request. Only runs when the person asks for it. */
export function requestLocation(): Promise<GeoState> {
  return new Promise(resolve => {
    if (!('geolocation' in navigator)) return resolve({ status: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
      p => resolve({ status: 'ok', pos: { lat: p.coords.latitude, lon: p.coords.longitude }, accuracy: p.coords.accuracy }),
      e => resolve({ status: e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  });
}
