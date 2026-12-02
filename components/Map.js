'use client';
import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import { decode, mode } from '../lib/format';
const STYLE = { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors · Routes © Digitransit' } },
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#F1F4F9' } }, { id: 'osm', type: 'raster', source: 'osm', paint: { 'raster-saturation': -0.75, 'raster-opacity': 0.75 } }] };
export default function Map({ itinerary }) {
  const el = useRef(), map = useRef(), markers = useRef([]);
  useEffect(() => {
    map.current = new maplibregl.Map({ container: el.current, style: STYLE, center: [24.97, 60.24], zoom: 10 });
    map.current.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    return () => map.current.remove();
  }, []);
  useEffect(() => {
    const m = map.current;
    const draw = () => {
      const data = { type: 'FeatureCollection', features: (itinerary?.legs || []).map(l => ({ type: 'Feature', properties: { color: mode(l.mode)[0], mode: l.mode }, geometry: { type: 'LineString', coordinates: decode(l.legGeometry.points) } })) };
      if (m.getSource('trip')) m.getSource('trip').setData(data);
      else {
        m.addSource('trip', { type: 'geojson', data });
        const line = (id, filter, paint) => m.addLayer({ id, type: 'line', source: 'trip', filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint });
        const solid = ['!', ['in', ['get', 'mode'], ['literal', ['WALK', 'FERRY']]]];
        line('casing', solid, { 'line-color': '#fff', 'line-width': 11 });
        line('ride', solid, { 'line-color': ['get', 'color'], 'line-width': 6 });
        line('dots', ['in', ['get', 'mode'], ['literal', ['WALK', 'FERRY']]], { 'line-color': ['get', 'color'], 'line-width': 5, 'line-dasharray': [0, 2] });
      }
      markers.current.forEach(x => x.remove()); markers.current = [];
      if (!itinerary) return;
      const pin = (cls, p, color) => { const d = document.createElement('div'); d.className = cls; if (color) d.style.background = color; d.title = p.name; markers.current.push(new maplibregl.Marker({ element: d }).setLngLat([p.lon, p.lat]).addTo(m)); };
      itinerary.legs.filter(l => l.mode !== 'WALK').forEach(l => pin('pin', l.from, mode(l.mode)[0]));
      pin('you', itinerary.legs[0].from); pin('dest', itinerary.legs.at(-1).to);
      const b = new maplibregl.LngLatBounds();
      data.features.forEach(f => f.geometry.coordinates.forEach(c => b.extend(c)));
      const wide = window.innerWidth > 800;
      m.fitBounds(b, { padding: wide ? 80 : 30, duration: 200 });
    };
    if (m.isStyleLoaded() || m.getSource('trip')) draw(); else m.once('load', draw);
    return () => m.off('load', draw);
  }, [itinerary]);
  return <div ref={el} className="map" />;
}
