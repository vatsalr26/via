'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { connectionRisks } from '@/domain/realtime';
import { searchToParams, type Prefs } from '@/domain/share';
import { bestTime, formatClock, minutesUntil } from '@/domain/time';
import type { Itinerary, Leg, Place, RouterId } from '@/domain/types';
import { api } from '@/lib/api';
import { LineBadge, Notice } from './common';
import { useI18n } from './i18n';
import { useNow, useOnline } from './hooks';
import { Timeline } from './Journey';

const POLL_MS = 30_000;

/** Current step of the trip at `now`. */
function stepAt(legs: Leg[], now: number) {
  const i = legs.findIndex(l => Date.parse(bestTime(l.end)) > now);
  return i < 0 ? null : { i, leg: legs[i]!, nextRide: legs.slice(i).find(l => l.transit) };
}

export function LiveTrip({ initial, router, destination, prefs, onEnd }: { initial: Itinerary; router: RouterId; destination: Place; prefs: Prefs; onEnd: () => void }) {
  const { t, locale } = useI18n();
  const now = useNow(5_000);
  const online = useOnline();
  const [it, setIt] = useState(initial);
  const [checked, setChecked] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [noLive, setNoLive] = useState(false);

  // Refresh every ride that has not ended yet. Stops when the tab is hidden.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const ctrl = new AbortController();
    const refresh = async () => {
      if (document.hidden || !navigator.onLine) { timer = setTimeout(refresh, POLL_MS); return; }
      setChecking(true);
      const legs = await Promise.all(it.legs.map(async l => {
        if (!l.transit || !l.id || Date.parse(bestTime(l.end)) < Date.now()) return l;
        try {
          const r = await api<{ leg: Leg }>(`/api/leg?id=${encodeURIComponent(l.id)}&router=${router}&lang=${locale}`, { signal: ctrl.signal });
          return r.leg;
        } catch { return l; }
      }));
      if (ctrl.signal.aborted) return;
      setIt(prev => ({ ...prev, legs, start: legs[0]!.start.estimated ?? prev.start, end: legs[legs.length - 1]!.end.estimated ?? prev.end }));
      setNoLive(legs.filter(l => l.transit).every(l => l.realtime === 'scheduled'));
      setChecked(Date.now());
      setChecking(false);
      timer = setTimeout(refresh, POLL_MS);
    };
    void refresh();
    const vis = () => { if (!document.hidden) { clearTimeout(timer); void refresh(); } };
    document.addEventListener('visibilitychange', vis);
    return () => { ctrl.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', vis); };
    // Poll the legs of the trip that was started; updates replace them in place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.key, router, locale]);

  // Keep the screen on during a live trip (where the browser allows it); released on leave.
  useEffect(() => {
    type WakeLock = { release: () => Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request: (k: 'screen') => Promise<WakeLock> } };
    if (!nav.wakeLock) return;
    let lock: WakeLock | null = null;
    let alive = true;
    const take = () => { if (!document.hidden) nav.wakeLock!.request('screen').then(l => { if (alive) lock = l; else void l.release(); }).catch(() => {}); };
    take();
    document.addEventListener('visibilitychange', take);
    return () => { alive = false; document.removeEventListener('visibilitychange', take); void lock?.release().catch(() => {}); };
  }, []);

  const step = useMemo(() => stepAt(it.legs, now), [it, now]);
  const risks = useMemo(() => connectionRisks(it.legs).filter(r => Date.parse(bestTime(it.legs[r.to]!.start)) > now), [it, now]);
  const cancelled = it.legs.find(l => l.transit && l.realtime === 'cancelled' && Date.parse(bestTime(l.end)) > now);

  // "Find another way" plans from where the person will be, leaving now.
  const replanHref = (from: { lat: number; lon: number; name: string }) => `/?${searchToParams({ from: { ...from, label: from.name, kind: 'stop' }, to: destination, when: { type: 'now' }, prefs })}` as never;
  const atRisk = risks[0];
  const replanFrom = atRisk ? it.legs[atRisk.from]!.to : cancelled ? cancelled.from : null;

  return (
    <section aria-labelledby="live-h">
      <div className="journey-head">
        <h1 id="live-h" className="title">{t.live.title}</h1>
      </div>
      <div className="live-next" aria-live="polite">
        {!step ? <p className="display" style={{ fontSize: 30 }}>{t.live.done}</p> : <Next step={step} now={now} />}
      </div>
      {cancelled && <Notice tone="alert" title={`${t.journey.cancelled}: ${t.modes[cancelled.mode]} ${cancelled.route?.shortName ?? ''}`} actions={replanFrom && <Link className="btn btn-primary btn-small" href={replanHref(replanFrom)}>{t.journey.findAlternative}</Link>}><p>{t.results.status.cancelled}</p></Notice>}
      {!cancelled && atRisk && <Notice tone="alert" title={t.journey.connectionRisk(atRisk.spareMin)} actions={replanFrom && <Link className="btn btn-secondary btn-small" href={replanHref(replanFrom)}>{t.journey.findAlternative}</Link>}><p>{it.legs[atRisk.from]!.to.name} → {t.modes[it.legs[atRisk.to]!.mode]} {it.legs[atRisk.to]!.route?.shortName ?? ''} {formatClock(bestTime(it.legs[atRisk.to]!.start))}</p></Notice>}
      {!online && <Notice tone="alert"><p>{t.live.offline}</p></Notice>}
      {noLive && <Notice><p>{t.live.noLiveData}</p></Notice>}
      <p className="caption" role="status">{checking && !checked ? t.live.checking : checked ? t.live.lastChecked(formatClock(checked)) : ''}</p>
      <div style={{ marginTop: 16 }}><Timeline it={it} destination={destination.name} /></div>
      <p className="caption" style={{ margin: '8px 0 16px' }}>{t.live.keepOpen}</p>
      <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={onEnd}>{t.live.end}</button>
    </section>
  );
}

function Next({ step, now }: { step: NonNullable<ReturnType<typeof stepAt>>; now: number }) {
  const { t } = useI18n();
  const { leg, nextRide } = step;
  const started = Date.parse(bestTime(leg.start)) <= now;
  if (leg.transit && started) {
    const m = minutesUntil(bestTime(leg.end), now);
    return (
      <>
        <p className="caption">{t.live.now}</p>
        <p className="title" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><LineBadge mode={leg.mode} line={leg.route?.shortName} />{t.live.ride(leg.to.name)}</p>
        <p className="countdown">{t.live.in(m)}</p>
        <p>{t.journey.getOff(leg.to.name)} · {formatClock(bestTime(leg.end))}</p>
      </>
    );
  }
  const target = nextRide ?? leg;
  const m = minutesUntil(bestTime(target.start), now);
  return (
    <>
      <p className="caption">{t.live.next}</p>
      {!leg.transit && <p className="strong">{leg.mode === 'TAXI' ? t.journey.rideTo(nextRide?.from.name ?? leg.to.name) : t.live.walkNow(leg.to.name)}</p>}
      {nextRide && <p className="title" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><LineBadge mode={nextRide.mode} line={nextRide.route?.shortName} />{t.live.board(nextRide.route?.shortName ?? t.modes[nextRide.mode], nextRide.headsign ?? nextRide.to.name)}</p>}
      <p className="countdown">{t.live.in(m)}</p>
      <p>{formatClock(bestTime(target.start))} · {target.from.name}{target.from.platform ? ` · ${target.mode === 'RAIL' ? t.journey.track(target.from.platform) : t.journey.platform(target.from.platform)}` : ''}</p>
    </>
  );
}
