'use client';
import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { accountsEnabled, deleteSynced, supabase, syncNow } from '@/lib/sync';
import { Notice } from './common';
import { useI18n } from './i18n';

export function Account() {
  const { t } = useI18n();
  const [sb, setSb] = useState<SupabaseClient | null>(null);
  const [email, setEmail] = useState('');
  const [user, setUser] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'info' | 'alert'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!accountsEnabled) return;
    let unsub: (() => void) | undefined;
    void supabase().then(c => {
      if (!c) return;
      setSb(c);
      void c.auth.getUser().then(({ data }) => setUser(data.user?.email ?? null));
      unsub = c.auth.onAuthStateChange((_e, s) => setUser(s?.user?.email ?? null)).data.subscription.unsubscribe;
    });
    return () => unsub?.();
  }, []);

  const run = async (f: () => Promise<string>) => {
    setBusy(true);
    try { setMsg({ tone: 'info', text: await f() }); } catch { setMsg({ tone: 'alert', text: t.states.error }); }
    setBusy(false);
  };

  return (
    <section aria-labelledby="acc-h">
      <h1 id="acc-h" className="display" style={{ fontSize: 34, lineHeight: '38px' }}>{t.account.title}</h1>
      <p style={{ margin: '12px 0' }}>{t.account.why}</p>
      {!accountsEnabled ? <Notice><p>{t.account.notConfigured}</p></Notice> : user ? (
        <>
          <p className="strong">{t.account.signedIn(user)}</p>
          <div className="btn-row" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={() => void run(async () => { await syncNow(sb!); return t.saved.syncOn; })}>{t.account.sync}</button>
            <button type="button" className="btn btn-secondary btn-small" disabled={busy} onClick={() => void run(async () => { await sb!.auth.signOut(); return t.account.signOut; })}>{t.account.signOut}</button>
            <button type="button" className="btn btn-text btn-small" disabled={busy} onClick={() => void run(async () => { await deleteSynced(sb!); return t.account.deleted; })}>{t.account.deleteData}</button>
          </div>
        </>
      ) : (
        <form onSubmit={e => { e.preventDefault(); void run(async () => {
          const { error } = await sb!.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/account` } });
          if (error) throw error;
          return t.account.sent;
        }); }}>
          <div className="when-inputs" style={{ gridTemplateColumns: '1fr' }}>
            <label>{t.account.email}<input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
          </div>
          <div className="actions"><button type="submit" className="btn btn-primary" disabled={busy || !sb}>{t.account.send}</button></div>
        </form>
      )}
      {msg && <Notice tone={msg.tone}><p>{msg.text}</p></Notice>}
    </section>
  );
}
