const BASE = 'https://api.digitransit.fi';
export function key() { return process.env.DIGITRANSIT_KEY; }
export async function dt(path, init = {}) {
  const r = await fetch(BASE + path, { ...init, cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { ...init.headers, 'digitransit-subscription-key': key() } });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Digitransit rejected the API key.' : `Digitransit returned ${r.status}.`);
  return r.json();
}
