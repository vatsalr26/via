'use client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getItem, write, type FavStop, type SavedMultiTrip, type SavedPlace, type SavedTrip } from './storage';

// Optional sync of saved items to the signed-in person's own rows (RLS: owner only).
// Loaded on the account page only; the planner never imports Supabase.

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const accountsEnabled = !!URL && !!KEY;

let client: SupabaseClient | null = null;
export async function supabase(): Promise<SupabaseClient | null> {
  if (!accountsEnabled) return null;
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(URL!, KEY!, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
  }
  return client;
}

type Kind = 'trip' | 'multi' | 'place' | 'stop';
interface Row { kind: Kind; item_id: string; data: unknown }

const placeId = (p: SavedPlace) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)},${p.tag ?? p.name}`.slice(0, 200);

function localRows(): Row[] {
  return [
    ...getItem('trips').map(x => ({ kind: 'trip' as const, item_id: x.id, data: x })),
    ...getItem('multi').map(x => ({ kind: 'multi' as const, item_id: x.id, data: x })),
    ...getItem('places').map(x => ({ kind: 'place' as const, item_id: placeId(x), data: x })),
    ...getItem('stops').map(x => ({ kind: 'stop' as const, item_id: x.id, data: x })),
  ];
}

/** Two-way merge by id: uploads local items, then adds remote items this device lacks. */
export async function syncNow(sb: SupabaseClient) {
  const rows = localRows();
  if (rows.length) {
    const { error } = await sb.from('user_items').upsert(rows, { onConflict: 'user_id,kind,item_id' });
    if (error) throw error;
  }
  const { data, error } = await sb.from('user_items').select('kind,item_id,data');
  if (error) throw error;
  const remote = (data ?? []) as Row[];
  const merge = <T,>(kind: Kind, local: T[], id: (x: T) => string) => {
    const have = new Set(local.map(id));
    return [...local, ...remote.filter(r => r.kind === kind && !have.has(r.item_id)).map(r => r.data as T)];
  };
  write('trips', merge<SavedTrip>('trip', getItem('trips'), x => x.id));
  write('multi', merge<SavedMultiTrip>('multi', getItem('multi'), x => x.id));
  write('places', merge<SavedPlace>('place', getItem('places'), placeId));
  write('stops', merge<FavStop>('stop', getItem('stops'), x => x.id));
  return remote.length;
}

/** Deletes every synced row of the signed-in person. Local copies stay on this device. */
export async function deleteSynced(sb: SupabaseClient) {
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return;
  const { error } = await sb.from('user_items').delete().eq('user_id', u.user.id);
  if (error) throw error;
}
