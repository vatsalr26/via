import type { Mode, Vehicle } from '@/domain/types';

// Minimal MQTT 3.1.1 over WebSocket, enough to read HSL's open high-frequency positioning
// feed (HFP v2, CC BY 4.0, no key): https://digitransit.fi/en/developers/apis/5-realtime-api/vehicle-positions/
// QoS 0 subscribe and receive only. Avoids a 100 KB MQTT library for one read-only feed.

const BROKER = 'wss://mqtt.hsl.fi:443/';

const str = (s: string) => { const b = new TextEncoder().encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function varint(n: number) { const out: number[] = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return out; }
const packet = (type: number, body: number[]) => new Uint8Array([type, ...varint(body.length), ...body]);

const MODES: Record<string, Mode> = { bus: 'BUS', tram: 'TRAM', train: 'RAIL', metro: 'SUBWAY', ferry: 'FERRY', ubus: 'BUS', robot: 'BUS' };

interface Vp { desi?: string; veh?: number; tst?: string; lat?: number | null; long?: number | null; hdg?: number; dl?: number }

/**
 * Subscribes to vehicle positions for HSL routes (route IDs without the "HSL:" prefix).
 * Calls `onVehicle` for each position. Returns a function that closes the connection.
 */
export function watchHslVehicles(routes: string[], onVehicle: (v: Vehicle) => void, onError?: () => void): () => void {
  if (!routes.length || typeof WebSocket === 'undefined') return () => {};
  const ws = new WebSocket(BROKER, 'mqtt');
  ws.binaryType = 'arraybuffer';
  let ping: ReturnType<typeof setInterval> | undefined;
  ws.onopen = () => {
    const id = `via-${Math.random().toString(36).slice(2, 10)}`;
    ws.send(packet(0x10, [...str('MQTT'), 4, 0x02, 0, 60, ...str(id)]));
    const topics = routes.slice(0, 10).flatMap(r => [...str(`/hfp/v2/journey/ongoing/vp/+/+/+/${r.replace(/^HSL:/, '')}/#`), 0]);
    ws.send(packet(0x82, [0, 1, ...topics]));
    ping = setInterval(() => ws.readyState === 1 && ws.send(new Uint8Array([0xc0, 0])), 30_000);
  };
  ws.onmessage = e => {
    const b = new Uint8Array(e.data as ArrayBuffer);
    if ((b[0]! & 0xf0) !== 0x30) return; // PUBLISH only
    let i = 1, mul = 1, len = 0, d: number;
    do { d = b[i++]!; len += (d & 127) * mul; mul *= 128; } while (d & 128 && i < 5);
    const tl = (b[i]! << 8) | b[i + 1]!;
    const topic = new TextDecoder().decode(b.subarray(i + 2, i + 2 + tl));
    const payload = b.subarray(i + 2 + tl, i + len);
    try {
      const vp = (JSON.parse(new TextDecoder().decode(payload)) as { VP?: Vp }).VP;
      if (!vp || vp.lat == null || vp.long == null) return;
      const parts = topic.split('/');
      // /hfp/v2/journey/ongoing/vp/<mode>/<oper>/<veh>/<route>/...
      const mode = MODES[parts[6] ?? ''] ?? 'BUS';
      onVehicle({ id: `HSL:${parts[7]}/${parts[8]}`, line: vp.desi ?? '', mode, lat: vp.lat, lon: vp.long, heading: vp.hdg, at: vp.tst ? Date.parse(vp.tst) : Date.now(), delaySec: vp.dl != null ? -vp.dl : undefined, feed: 'HSL' });
    } catch { /* ignore malformed message */ }
  };
  ws.onerror = () => onError?.();
  return () => { clearInterval(ping); try { if (ws.readyState === 1) ws.send(new Uint8Array([0xe0, 0])); ws.close(); } catch { /* already closed */ } };
}
