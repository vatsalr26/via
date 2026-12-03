'use client';
import { useEffect, useSyncExternalStore } from 'react';
import type { LatLon, Mode } from '@/domain/types';

// What the map shows. Pages publish a scene; the lazily loaded map draws it.
// Keeping this outside React state means the panel never waits for the map.

export interface SceneLine { id: string; mode: Mode; walk: boolean; coords: [number, number][]; dim?: boolean }
/** `num` draws a numbered city pin (multi-city) that sits above the point, leaving the map's place name readable. */
export interface SceneStop extends LatLon { id: string; mode: Mode; label: string; href?: string; num?: string; ends?: boolean }
export interface Scene {
  lines: SceneLine[];
  stops: SceneStop[];
  from?: LatLon & { label: string };
  to?: LatLon & { label: string };
  you?: LatLon;
  /** Fit these points; otherwise the lines, stops and places. */
  focus?: LatLon[];
  /** Live vehicle sources the current view can use. */
  vehicles?: { hslRoutes: string[]; foliLines: string[] };
  /** Centre for city bike stations. */
  bikesNear?: LatLon;
}

export type Snap = 'peek' | 'half' | 'full';

let scene: Scene = { lines: [], stops: [] };
let snap: Snap = 'half';
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };

export const getScene = () => scene;
export const useScene = () => useSyncExternalStore(subscribe, getScene, getScene);
export const setSnap = (s: Snap) => { if (s !== snap) { snap = s; emit(); } };
export const useSnap = () => useSyncExternalStore(subscribe, () => snap, () => 'half' as Snap);

/** Publish a scene while the calling component is mounted. Pass a memoised value. */
export function usePublishScene(next: Scene | null) {
  useEffect(() => {
    if (!next) return;
    scene = next;
    emit();
  }, [next]);
}
