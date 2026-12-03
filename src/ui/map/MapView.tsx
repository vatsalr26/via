'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl, { type GeoJSONSource, type Map as MlMap, type Marker } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import type { BikeStation, Mode, Vehicle } from '@/domain/types';
import { api } from '@/lib/api';
import { useI18n } from '../i18n';
import { useDesktop, useReducedMotion } from '../hooks';
import { useTheme } from '../theme';
import { MODE_COLOR } from '../modes';
import { Icon } from '../icons';
import { getScene, useScene, useSnap, type Scene } from './store';
import { mapStyle } from './style';
import { watchHslVehicles } from './hsl-mqtt';

const HELSINKI: [number, number] = [24.94, 60.17];
type RouteData = Extract<Parameters<GeoJSONSource['setData']>[0], { type: 'FeatureCollection' }>;

// Small white glyphs for stop pins (same shapes as ui/icons, as strings for DOM markers).
const GLYPH: Partial<Record<Mode, string>> = {
  BUS: '<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 11h14M8 21v-3M16 21v-3"/>',
  RAIL: '<rect x="6" y="3" width="12" height="14" rx="4"/><path d="M6 11h12M9 21l1.5-4M15 21l-1.5-4"/>',
  TRAM: '<rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9 2h6M12 2v4M6 12h12"/>',
  SUBWAY: '<path d="M7.5 16.5v-9l4.5 6 4.5-6v9"/>',
  FERRY: '<path d="M3 17c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M5 14l1-5h12l1 5"/>',
  AIRPLANE: '<path d="M10.5 3.5a1.5 1.5 0 0 1 3 0V9l7 4v2l-7-2v4.5l2 1.5v1.5L12 19l-3.5 1.5V19l2-1.5V13l-7 2v-2l7-4z"/>',
};
const svg = (m: Mode) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPH[m] ?? GLYPH.BUS}</svg>`;

/** Marker element. `svgMarkup` must be one of our own constants; feed text goes in `text`. */
function el(className: string, svgMarkup = '', style: Partial<CSSStyleDeclaration> = {}, title?: string, text?: string) {
  const d = document.createElement('div');
  d.className = className;
  if (svgMarkup) d.innerHTML = svgMarkup;
  if (text) d.textContent = text;
  Object.assign(d.style, style);
  if (title) { d.title = title; d.setAttribute('aria-label', title); d.setAttribute('role', 'img'); }
  return d;
}

function webglOk() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') ?? c.getContext('webgl')); } catch { return false; }
}

export default function MapView() {
  const { t, locale } = useI18n();
  const { dark } = useTheme();
  const desktop = useDesktop();
  const reduced = useReducedMotion();
  const snap = useSnap();
  const scene = useScene();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const vehicleMarkers = useRef(new Map<string, Marker>());
  const bikeMarkers = useRef<Marker[]>([]);
  const [ready, setReady] = useState(false);
  const styleKey = useRef('');
  const themeDark = useRef(dark);
  const lastRoute = useRef<RouteData>({ type: 'FeatureCollection', features: [] });
  // MapView only renders in the browser (loaded with ssr: false).
  const [failed, setFailed] = useState(() => !webglOk());
  const [showVehicles, setShowVehicles] = useState(true);
  const [showBikes, setShowBikes] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Our route layers. Safe to call again: a theme or language change replaces the base style
  // (and with it our layers), so this runs on every style load.
  const addRouteLayers = (m: MlMap, isDark: boolean) => {
    if (!m.getSource('route')) m.addSource('route', { type: 'geojson', data: lastRoute.current });
    const layer = (spec: Parameters<MlMap['addLayer']>[0]) => { if (!m.getLayer(spec.id)) m.addLayer(spec); };
    const solid: maplibregl.FilterSpecification = ['==', ['get', 'walk'], false];
    // A soft glow under the line lifts the route off the base map.
    layer({ id: 'route-glow', type: 'line', source: 'route', filter: solid, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 18, 'line-blur': 10, 'line-opacity': ['case', ['get', 'dim'], 0, isDark ? 0.55 : 0.28] } });
    layer({ id: 'route-case', type: 'line', source: 'route', filter: solid, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': isDark ? '#0B1020' : '#FFFFFF', 'line-width': 10, 'line-opacity': ['case', ['get', 'dim'], 0.4, 1] } });
    layer({ id: 'route-line', type: 'line', source: 'route', filter: ['all', solid, ['!=', ['get', 'mode'], 'FERRY']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 6, 'line-opacity': ['case', ['get', 'dim'], 0.35, 1] } });
    layer({ id: 'route-ferry', type: 'line', source: 'route', filter: ['==', ['get', 'mode'], 'FERRY'], layout: { 'line-cap': 'round' }, paint: { 'line-color': MODE_COLOR.FERRY, 'line-width': 6, 'line-dasharray': [0.1, 1.6] } });
    layer({ id: 'route-walk', type: 'line', source: 'route', filter: ['==', ['get', 'walk'], true], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': isDark ? '#A9B2CC' : '#5B6480', 'line-width': 4, 'line-dasharray': [0.1, 1.8] } });
  };

  // Create once.
  useEffect(() => {
    if (!box.current || failed) return;
    let m: MlMap;
    try {
      m = new maplibregl.Map({
        container: box.current, style: mapStyle(dark, locale), center: HELSINKI, zoom: 11,
        // Attribution is shown in the page footer (About and data), not over the map.
        attributionControl: false, fadeDuration: reduced ? 0 : 200, cooperativeGestures: false,
      });
    } catch {
      // The browser refused a WebGL context: report it from the external system, once.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(true);
      return;
    }
    map.current = m;
    styleKey.current = `${dark}-${locale}`;
    m.on('error', e => { if (String(e.error?.message ?? '').includes('WebGL')) setFailed(true); });
    m.on('style.load', () => { addRouteLayers(m, themeDark.current); setReady(true); });
    return () => { m.remove(); map.current = null; };
    // Style is chosen once; a theme or language change swaps the style below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Theme or language change: swap the base style. Our layers come back on 'style.load'.
  useEffect(() => {
    themeDark.current = dark;
    const m = map.current;
    const key = `${dark}-${locale}`;
    if (!m || styleKey.current === key) return;
    styleKey.current = key;
    m.setStyle(mapStyle(dark, locale), { diff: false });
  }, [dark, locale]);

  const padding = () => {
    const h = box.current?.clientHeight ?? 600;
    if (desktop) return { top: 64, bottom: 64, left: 64, right: 72 };
    const sheet = snap === 'peek' ? 148 : snap === 'half' ? window.innerHeight * 0.58 : window.innerHeight * 0.92;
    return { top: 56, left: 32, right: 64, bottom: Math.min(h - 120, sheet + 24) };
  };

  const fit = (s: Scene = getScene()) => {
    const m = map.current;
    if (!m) return;
    const pts: [number, number][] = [
      ...(s.focus ?? []).map(p => [p.lon, p.lat] as [number, number]),
      ...(s.focus?.length ? [] : [...s.lines.flatMap(l => l.coords), ...s.stops.map(p => [p.lon, p.lat] as [number, number]),
        ...[s.from, s.to, s.you].filter(Boolean).map(p => [p!.lon, p!.lat] as [number, number])]),
    ];
    if (!pts.length) return;
    const b = new maplibregl.LngLatBounds(pts[0], pts[0]);
    pts.forEach(p => b.extend(p));
    m.fitBounds(b, { padding: padding(), maxZoom: 16, duration: reduced ? 0 : 400 });
  };

  // Draw the scene.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    lastRoute.current = {
      type: 'FeatureCollection',
      features: scene.lines.map(l => ({ type: 'Feature', properties: { mode: l.mode, walk: l.walk, dim: !!l.dim, color: MODE_COLOR[l.mode] }, geometry: { type: 'LineString', coordinates: l.coords } })),
    };
    (m.getSource('route') as GeoJSONSource | undefined)?.setData(lastRoute.current);
    markers.current.forEach(mk => mk.remove());
    const add = (node: HTMLElement, p: { lat: number; lon: number }, anchor: 'center' | 'bottom' = 'center') => markers.current.push(new maplibregl.Marker({ element: node, anchor }).setLngLat([p.lon, p.lat]).addTo(m));
    for (const s of scene.stops) {
      if (s.num) { add(el(`city-pin${s.ends ? ' ends' : ''}`, '', {}, s.label, s.num), s, 'bottom'); continue; }
      const node = el('stop-pin', svg(s.mode), { background: MODE_COLOR[s.mode] }, s.label);
      if (s.href) { node.style.cursor = 'pointer'; node.addEventListener('click', () => { window.location.href = s.href!; }); }
      add(node, s);
    }
    // The start gets its own ring, unless it is the person's live position (drawn below).
    if (scene.from && !scene.you) add(el('origin-pin', '', {}, scene.from.label), scene.from);
    if (scene.to) add(el('dest-pin', '', {}, scene.to.label), scene.to);
    if (scene.you) add(el('you-dot', '', {}, t.map.you), scene.you);
    fit(scene);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, ready]);

  // Live vehicles: HSL over MQTT, Föli polled through our API (shared 3 s cache).
  useEffect(() => {
    const m = map.current;
    const v = scene.vehicles;
    const clear = () => { vehicleMarkers.current.forEach(mk => mk.remove()); vehicleMarkers.current.clear(); };
    if (!m || !ready || !showVehicles || !v || (!v.hslRoutes.length && !v.foliLines.length)) { clear(); return; }
    const place = (veh: Vehicle) => {
      const label = `${t.modes[veh.mode]} ${veh.line}`;
      const existing = vehicleMarkers.current.get(veh.id);
      if (existing) { existing.setLngLat([veh.lon, veh.lat]); return; }
      if (vehicleMarkers.current.size > 80) return;
      const node = el('vehicle', '', { background: MODE_COLOR[veh.mode] }, label, veh.line);
      vehicleMarkers.current.set(veh.id, new maplibregl.Marker({ element: node }).setLngLat([veh.lon, veh.lat]).addTo(m));
    };
    const stopHsl = watchHslVehicles(v.hslRoutes, place, () => setMsg(t.map.vehiclesNone));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ctrl = new AbortController();
    const poll = async () => {
      try {
        const r = await api<{ vehicles: Vehicle[] }>(`/api/vehicles?feed=foli&lines=${encodeURIComponent(v.foliLines.join(','))}`, { signal: ctrl.signal });
        const seen = new Set(r.vehicles.map(x => x.id));
        vehicleMarkers.current.forEach((mk, id) => { if (id.startsWith('FOLI:') && !seen.has(id)) { mk.remove(); vehicleMarkers.current.delete(id); } });
        r.vehicles.forEach(place);
        if (!r.vehicles.length && !v.hslRoutes.length) setMsg(t.map.vehiclesNone);
      } catch { /* the map is optional; keep the last positions */ }
      if (!document.hidden) timer = setTimeout(poll, 5_000);
    };
    if (v.foliLines.length) void poll();
    const vis = () => { if (!document.hidden && v.foliLines.length) { clearTimeout(timer); void poll(); } };
    document.addEventListener('visibilitychange', vis);
    return () => { stopHsl(); ctrl.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', vis); clear(); };
  }, [scene.vehicles, ready, showVehicles, t]);

  // City bikes.
  useEffect(() => {
    const m = map.current;
    bikeMarkers.current.forEach(mk => mk.remove());
    bikeMarkers.current = [];
    if (!m || !ready || !showBikes) return;
    const c = scene.bikesNear ?? scene.from ?? (() => { const x = m.getCenter(); return { lat: x.lat, lon: x.lng }; })();
    const ctrl = new AbortController();
    api<{ stations: BikeStation[]; inSeason: boolean }>(`/api/bikes?lat=${c.lat}&lon=${c.lon}&radius=1500`, { signal: ctrl.signal }).then(r => {
      if (!r.inSeason) { setMsg(t.map.bikesOutOfSeason); return; }
      for (const s of r.stations.slice(0, 60)) {
        const label = `${s.name}: ${t.map.bikesAvailable(s.bikes)}`;
        bikeMarkers.current.push(new maplibregl.Marker({ element: el(`bike-pin${s.operative ? '' : ' off'}`, '', {}, label, String(s.bikes)) }).setLngLat([s.lon, s.lat]).addTo(m));
      }
    }).catch(() => setMsg(t.states.upstream));
    return () => ctrl.abort();
  }, [showBikes, ready, scene.bikesNear, scene.from, t]);

  useEffect(() => { if (msg) { const id = setTimeout(() => setMsg(null), 5000); return () => clearTimeout(id); } }, [msg]);

  if (failed) return <p className="map-msg" role="status">{t.map.failed}</p>;
  const hasVehicles = !!scene.vehicles && (scene.vehicles.hslRoutes.length > 0 || scene.vehicles.foliLines.length > 0);
  return (
    <>
      <div ref={box} className="map" role="region" aria-label={t.map.label} />
      {!ready && <p className="map-msg" role="status">{t.map.loading}</p>}
      {msg && <p className="map-msg" role="status">{msg}</p>}
      <div className="map-tools">
        {(scene.lines.length > 0 || scene.stops.length > 0) && <button type="button" onClick={() => fit()} aria-label={t.map.recenter} title={t.map.recenter}><Icon.locate /></button>}
        {hasVehicles && <button type="button" aria-pressed={showVehicles} onClick={() => setShowVehicles(v => !v)} aria-label={t.map.vehicles} title={t.map.vehicles}><Icon.live /></button>}
        <button type="button" aria-pressed={showBikes} onClick={() => setShowBikes(v => !v)} aria-label={t.map.bikes} title={t.map.bikes}><Icon.bike /></button>
      </div>
    </>
  );
}
