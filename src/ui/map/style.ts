import type { StyleSpecification } from 'maplibre-gl';
import type { Locale } from '@/domain/types';

// V4 map style on OpenFreeMap vector tiles (OpenMapTiles schema). No key; attribution required.
// Colours mirror the V4 map tokens. OpenFreeMap glyphs offer Noto Sans only, so labels use
// Noto Sans Bold instead of Hanken Grotesk (closest weight to the V4 12/700 label).

const PALETTE = {
  light: { land: '#F1F4F9', blocks: '#E6EBF4', water: '#CDE2F3', park: '#DCEBE1', road: '#FFFFFF', roadCase: '#E1E5EE', major: '#FFFFFF', majorCase: '#D3D9E6', rail: '#C9CFDD', label: '#0A1640', minorLabel: '#5B6480', halo: '#FFFFFF' },
  dark: { land: '#121829', blocks: '#1A2238', water: '#1B2B45', park: '#17302A', road: '#222B44', roadCase: '#1A2238', major: '#2B3655', majorCase: '#1A2238', rail: '#2E3858', label: '#EEF1F8', minorLabel: '#A9B2CC', halo: '#0B1020' },
};

export const ATTRIBUTION = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

export function mapStyle(dark: boolean, locale: Locale): StyleSpecification {
  const c = dark ? PALETTE.dark : PALETTE.light;
  const name = ['coalesce', ['get', `name:${locale}`], ['get', 'name']] as unknown as string;
  const minor = ['minor', 'service', 'track'];
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: ATTRIBUTION } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': c.land } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': c.park } },
      { id: 'landcover', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland']]], paint: { 'fill-color': c.park, 'fill-opacity': 0.7 } },
      { id: 'landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'industrial', 'retail']]], paint: { 'fill-color': c.blocks, 'fill-opacity': 0.6 } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': c.water } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': c.water, 'line-width': 1.5 } },
      { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.blocks } },
      { id: 'road-minor-case', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13, filter: ['in', ['get', 'class'], ['literal', minor]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.roadCase, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 18, 14] } },
      { id: 'road-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13, filter: ['in', ['get', 'class'], ['literal', minor]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.road, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 18, 11] } },
      { id: 'road-major-case', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.majorCase, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 18, 20] } },
      { id: 'road-major', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.major, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.3, 18, 16] } },
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': c.rail, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 18, 3] } },
      { id: 'water-label', type: 'symbol', source: 'omt', 'source-layer': 'water_name', layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 12 }, paint: { 'text-color': dark ? '#7FA7CF' : '#3D6E99', 'text-halo-color': c.halo, 'text-halo-width': 1.2 } },
      { id: 'street-label', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 14, layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'symbol-placement': 'line' }, paint: { 'text-color': c.minorLabel, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'place-minor', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: ['in', ['get', 'class'], ['literal', ['suburb', 'neighbourhood', 'quarter', 'village', 'hamlet']]], minzoom: 11, layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-max-width': 8 }, paint: { 'text-color': c.minorLabel, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'place-major', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]], layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 5, 11, 12, 15], 'text-max-width': 8 }, paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
    ],
  };
}
