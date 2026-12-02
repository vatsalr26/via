import { foliVehicles } from '@/providers/foli/vehicles';
import { CACHE } from '@/server/cache';
import { route } from '@/server/route';
import { VehiclesQuery } from '@/server/schemas';

// HSL vehicles come straight from HSL's MQTT broker in the browser; Föli has no push feed,
// so it is proxied here with a shared 3-second cache.
export const GET = route({ name: 'vehicles', query: VehiclesQuery, limit: { limit: 40, windowMs: 60_000 }, cache: CACHE.vehicles },
  async ({ query: { lines } }) => ({ vehicles: await foliVehicles(lines), source: 'Föli (CC BY 4.0)', fetchedAt: new Date().toISOString() }));
