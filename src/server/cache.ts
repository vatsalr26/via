/**
 * Small in-memory TTL cache, per server instance. Used only for data that is safe to
 * reuse for a while (place search, alerts, bike stations, vehicle positions). Plans are kept
 * for 20 seconds only, to share identical upstream requests; departures are never cached.
 */
export class TtlCache<V> {
  private map = new Map<string, { at: number; value: Promise<V> }>();
  constructor(private ttlMs: number, private max = 500) {}

  get(key: string, load: () => Promise<V>): Promise<V> {
    const now = Date.now();
    const hit = this.map.get(key);
    if (hit && now - hit.at < this.ttlMs) return hit.value;
    const value = load();
    this.map.set(key, { at: now, value });
    // A failed load must not be cached.
    value.catch(() => { if (this.map.get(key)?.value === value) this.map.delete(key); });
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
    return value;
  }

  clear() { this.map.clear(); }
}

/** CDN cache policy per data type (seconds). */
export const CACHE = {
  geocode: 'public, s-maxage=86400, stale-while-revalidate=3600',
  alerts: 'public, s-maxage=60',
  bikes: 'public, s-maxage=30',
  vehicles: 'public, s-maxage=3',
  live: 'no-store',
} as const;
