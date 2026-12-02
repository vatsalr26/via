import { env } from './env';

type Level = 'debug' | 'info' | 'warn' | 'error';
const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

// Strings that must never reach logs, however they got into a message.
function redact(value: unknown): unknown {
  const key = process.env.DIGITRANSIT_KEY;
  if (typeof value === 'string') {
    let out = value.replace(/digitransit-subscription-key=[^&\s"]+/gi, 'digitransit-subscription-key=[redacted]');
    if (key && key.length >= 8) out = out.split(key).join('[redacted]');
    return out;
  }
  if (value instanceof Error) return { name: value.name, message: redact(value.message) };
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redact(v)]));
  return value;
}

/** Structured JSON logging: one line per event, easy to search in Vercel logs. */
export function log(level: Level, event: string, fields: Record<string, unknown> = {}) {
  let min: Level = 'info';
  try { min = env().LOG_LEVEL; } catch { /* fall back to info */ }
  if (order[level] < order[min]) return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...(redact(fields) as object) });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
