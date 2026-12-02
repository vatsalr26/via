import { z } from 'zod';
import { TRANSIT_MODES } from '@/domain/types';

// Request validation for every API route.

export const Locale = z.enum(['en', 'fi', 'sv']).catch('en');
const lat = z.coerce.number().min(-90).max(90);
const lon = z.coerce.number().min(-180).max(180);
export const Router = z.enum(['hsl', 'waltti', 'varely', 'finland']);

export const GeocodeQuery = z.object({
  q: z.string().trim().max(120).default(''),
  lang: Locale,
  lat: lat.optional(),
  lon: lon.optional(),
});

export const PointQuery = z.object({ lat, lon, lang: Locale });

const PlaceInput = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  name: z.string().trim().min(1).max(200),
});

/** "YYYY-MM-DDTHH:mm" Finnish local time. */
const LocalDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Use YYYY-MM-DDTHH:mm');

export const Preferences = z.object({
  fewerChanges: z.boolean().default(false),
  lessWalking: z.boolean().default(false),
  wheelchair: z.boolean().default(false),
  modes: z.array(z.enum(TRANSIT_MODES)).max(TRANSIT_MODES.length).default([]),
  bike: z.enum(['none', 'own', 'citybike']).default('none'),
  walkSpeed: z.enum(['slow', 'normal', 'fast']).default('normal'),
});

export const PlanBody = z.object({
  from: PlaceInput,
  to: PlaceInput,
  when: z.discriminatedUnion('type', [
    z.object({ type: z.literal('now') }),
    z.object({ type: z.literal('depart'), at: LocalDateTime }),
    z.object({ type: z.literal('arrive'), at: LocalDateTime }),
  ]).default({ type: 'now' }),
  cursor: z.object({ value: z.string().min(1).max(4000), router: Router, direction: z.enum(['earlier', 'later']) }).optional(),
  prefs: Preferences.default({ fewerChanges: false, lessWalking: false, wheelchair: false, modes: [], bike: 'none', walkSpeed: 'normal' }),
  lang: Locale.default('en'),
});
export type PlanBody = z.infer<typeof PlanBody>;

export const LegQuery = z.object({ id: z.string().min(8).max(2000), router: Router, lang: Locale });

export const StopParams = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]+:[A-Za-z0-9_.:-]+$/).max(120) });

export const BikesQuery = z.object({ lat, lon, radius: z.coerce.number().int().min(100).max(3000).default(800) });

export const VehiclesQuery = z.object({
  feed: z.enum(['foli']),
  lines: z.string().max(200).optional().transform(v => (v ? v.split(',').map(s => s.trim()).filter(Boolean).slice(0, 20) : [])),
});
