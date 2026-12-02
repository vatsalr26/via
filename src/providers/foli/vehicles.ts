import { z } from 'zod';
import type { Vehicle } from '@/domain/types';
import { TtlCache } from '@/server/cache';
import { fetchJson } from '@/server/http';

// Föli (Turku region) live vehicle positions, SIRI VM as JSON.
// Open data, CC BY 4.0, no key. Föli asks clients not to poll more than every 3 seconds,
// so one shared server cache answers every browser.
// Docs: https://data.foli.fi/doc/siri-vm/en (checked 2026-12-03).

const URL = 'http://data.foli.fi/siri/vm';

const FoliVehicle = z.object({
  monitored: z.boolean().optional(),
  recordedattime: z.number(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  publishedlinename: z.string().optional(),
  lineref: z.string().optional(),
  vehicleref: z.string().optional(),
  destinationname: z.string().optional(),
  delaysecs: z.number().optional(),
}).loose();

export const FoliVm = z.object({
  status: z.string(),
  result: z.object({ vehicles: z.record(z.string(), FoliVehicle).default({}) }).loose(),
}).loose();

const cache = new TtlCache<Vehicle[]>(3_000, 4);

/** Positions no older than two minutes. Lines filter by published line name. */
export async function foliVehicles(lines: string[] = []): Promise<Vehicle[]> {
  const all = await cache.get('all', async () => {
    const data = await fetchJson(URL, { headers: { 'user-agent': 'VIA journey planner' } }, { schema: FoliVm, name: 'foli-vm', timeoutMs: 6_000 });
    const now = Date.now();
    return Object.entries(data.result.vehicles).flatMap(([id, v]): Vehicle[] => {
      if (!v.monitored || v.latitude == null || v.longitude == null) return [];
      const at = v.recordedattime * 1000;
      if (now - at > 120_000) return [];
      return [{ id: `FOLI:${id}`, line: v.publishedlinename ?? v.lineref ?? '', mode: 'BUS', lat: v.latitude, lon: v.longitude, at, delaySec: v.delaysecs, headsign: v.destinationname, feed: 'FOLI' }];
    });
  });
  if (!lines.length) return all;
  const want = new Set(lines.map(l => l.toUpperCase()));
  return all.filter(v => want.has(v.line.toUpperCase()));
}
