import type { StyleSpecification } from 'maplibre-gl';
import type { Locale } from '@/domain/types';

// V4 map style on OpenFreeMap vector tiles (OpenMapTiles schema). No key; attribution required.
// Colours mirror the V4 map tokens. OpenFreeMap glyphs offer Noto Sans only, so labels use
// Noto Sans Bold instead of Hanken Grotesk (closest weight to the V4 12/700 label).

const PALETTE = {
  light: { land: '#F4F6FA', blocks: '#EAEEF5', building: '#E1E6F0', buildingEdge: '#D3DAE7', water: '#C9DFF2', waterEdge: '#B3D0EA', park: '#DDEEDF', wood: '#D3E8D6', road: '#FFFFFF', roadCase: '#DDE2EC', major: '#FFFFFF', majorCase: '#CCD4E3', motorway: '#FDFDFF', motorwayCase: '#B9C4DA', rail: '#A9B3C8', railTie: '#F4F6FA', station: '#1435C8', border: '#9AA5BE', label: '#0A1640', minorLabel: '#5B6480', waterLabel: '#3D6E99', halo: '#FFFFFF' },
  dark: { land: '#0F1424', blocks: '#151C30', building: '#1B2339', buildingEdge: '#232D48', water: '#0C1B33', waterEdge: '#14284A', park: '#13261F', wood: '#112219', road: '#1F2840', roadCase: '#151C30', major: '#2A3554', majorCase: '#151C30', motorway: '#34406A', motorwayCase: '#151C30', rail: '#3A4668', railTie: '#0F1424', station: '#8EA4FF', border: '#4A5677', label: '#EEF1F8', minorLabel: '#A9B2CC', waterLabel: '#7FA7CF', halo: '#0B1020' },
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
      { id: 'landcover', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland']]], paint: { 'fill-color': ['match', ['get', 'class'], 'wood', c.wood, c.park], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 12, 0.8] } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': c.park } },
      { id: 'landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'industrial', 'retail']]], paint: { 'fill-color': c.blocks, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.3, 13, 0.7] } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': c.water, 'fill-antialias': true } },
      { id: 'water-edge', type: 'line', source: 'omt', 'source-layer': 'water', minzoom: 9, paint: { 'line-color': c.waterEdge, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.5, 16, 1.5] } },
      { id: 'waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': c.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 16, 3] } },
      { id: 'aeroway', type: 'line', source: 'omt', 'source-layer': 'aeroway', minzoom: 10, filter: ['in', ['get', 'class'], ['literal', ['runway', 'taxiway']]], paint: { 'line-color': c.majorCase, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 16, ['match', ['get', 'class'], 'runway', 30, 8]] } },
      { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.building, 'fill-outline-color': c.buildingEdge, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } },
      { id: 'border', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.border, 'line-width': 1.2, 'line-dasharray': [3, 2] } },
      { id: 'road-minor-case', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13, filter: ['in', ['get', 'class'], ['literal', minor]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.roadCase, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 2, 18, 16] } },
      { id: 'road-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 13, filter: ['in', ['get', 'class'], ['literal', minor]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.road, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 1, 18, 13] } },
      { id: 'road-major-case', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['trunk', 'primary', 'secondary', 'tertiary']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.majorCase, 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 6, 0.5, 18, 22] } },
      { id: 'road-major', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['in', ['get', 'class'], ['literal', ['trunk', 'primary', 'secondary', 'tertiary']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.major, 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 6, 0.3, 18, 18] } },
      { id: 'motorway-case', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'motorway'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.motorwayCase, 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 5, 0.8, 18, 26] } },
      { id: 'motorway', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'motorway'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.motorway, 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 5, 0.4, 18, 21] } },
      // Railways as classic tracks: a line with ties from zoom 11.
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': c.rail, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 18, 3] } },
      { id: 'rail-ties', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11, filter: ['==', ['get', 'class'], 'rail'], paint: { 'line-color': c.rail, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3, 18, 9], 'line-dasharray': [0.2, 2.2] } },
      { id: 'water-label', type: 'symbol', source: 'omt', 'source-layer': 'water_name', layout: { 'text-field': name, 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'text-letter-spacing': 0.05 }, paint: { 'text-color': c.waterLabel, 'text-halo-color': c.halo, 'text-halo-width': 1.2 } },
      { id: 'street-label', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 14, layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'symbol-placement': 'line' }, paint: { 'text-color': c.minorLabel, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      // Train stations: a ring and the name, so the network reads at a glance.
      { id: 'station-dot', type: 'circle', source: 'omt', 'source-layer': 'poi', minzoom: 12, filter: ['all', ['==', ['get', 'class'], 'railway'], ['==', ['get', 'subclass'], 'station']], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 3, 16, 6], 'circle-color': c.halo, 'circle-stroke-color': c.station, 'circle-stroke-width': 2 } },
      { id: 'station-label', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 13, filter: ['all', ['==', ['get', 'class'], 'railway'], ['==', ['get', 'subclass'], 'station']], layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.8], 'text-max-width': 8 }, paint: { 'text-color': c.station, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'place-minor', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: ['in', ['get', 'class'], ['literal', ['suburb', 'neighbourhood', 'quarter', 'village', 'hamlet']]], minzoom: 11, layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-max-width': 8, 'text-transform': 'uppercase', 'text-letter-spacing': 0.08 }, paint: { 'text-color': c.minorLabel, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'place-major', type: 'symbol', source: 'omt', 'source-layer': 'place', filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]], layout: { 'text-field': name, 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 5, ['match', ['get', 'class'], 'city', 12, 10], 12, 16], 'text-max-width': 8, 'text-letter-spacing': ['interpolate', ['linear'], ['zoom'], 5, 0.12, 12, 0.02], 'text-transform': ['step', ['zoom'], 'uppercase', 10, 'none'] }, paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.8 } },
    ],
  };
}
