'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toICS } from '@/domain/ics';
import { labelItineraries } from '@/domain/ranking';
import { decodeTrip, encodeTrip, searchToParams, DEFAULT_PREFS, type MultiTrip, type TripStop } from '@/domain/share';
import { formatClock, formatDay, toHelsinkiLocal } from '@/domain/time';
import type { Itinerary, Place, PlanResult } from '@/domain/types';
import { api } from '@/lib/api';
import { getItem, useStored, write } from '@/lib/storage';
import { errorMessage, LegChain } from './common';
import { Icon } from './icons';
import { useI18n } from './i18n';
import { usePublishScene } from './map/store';
import { PlaceField } from './PlaceField';
import { durationText } from './Results';
import { sceneFor } from './Planner';

type LegResult = { status: 'loading' } | { status: 'ok'; it: Itinerary; source: string } | { status: 'none'; note?: string } | { status: 'error'; message: string };

const today = () => toHelsinkiLocal(Date.now()).slice(0, 10);
const addDays = (d: string, n: number) => toHelsinkiLocal(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).slice(0, 10);

export function Trips() {
  const { t, locale } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const savedMulti = useStored('multi');
  const [trip, setTrip] = useState<MultiTrip>(() => decodeTrip(params.get('t')) ?? { stops: [] });
  const [legs, setLegs] = useState<LegResult[]>([]);
  const [removed, setRemoved] = useState<{ stop: TripStop; index: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [adding, setAdding] = useState<Place | null>(null);

  // Keep the URL shareable as the plan changes.
  useEffect(() => {
    const q = trip.stops.length ? `?t=${encodeTrip(trip)}` : '';
    router.replace(`/trips${q}` as never, { scroll: false });
  }, [trip, router]);

  const stops = trip.stops;
  const setStops = (s: TripStop[]) => { setTrip({ ...trip, stops: s }); setLegs([]); };
  const add = (p: Place | null) => {
    if (!p) return;
    const prev = stops[stops.length - 1];
    const day = prev?.day ? addDays(prev.day, 1) : today();
    setStops([...stops.map((s, i) => (i === stops.length - 1 && !s.day ? { ...s, day, after: s.after ?? '09:00' } : s)), { place: p }]);
    setAdding(null);
  };
  const move = (i: number, d: -1 | 1) => { const s = [...stops]; [s[i], s[i + d]] = [s[i + d]!, s[i]!]; setStops(s); };
  const remove = (i: number) => { setRemoved({ stop: stops[i]!, index: i }); setStops(stops.filter((_, k) => k !== i)); };
  const undo = () => { if (!removed) return; const s = [...stops]; s.splice(removed.index, 0, removed.stop); setStops(s); setRemoved(null); };
  useEffect(() => { if (removed) { const id = setTimeout(() => setRemoved(null), 6000); return () => clearTimeout(id); } }, [removed]);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2500); };

  const plan = async () => {
    const pairs = stops.slice(0, -1).map((s, i) => [s, stops[i + 1]!] as const);
    setLegs(pairs.map(() => ({ status: 'loading' })));
    const prefs = getItem('prefs') ?? DEFAULT_PREFS;
    // One at a time keeps us well inside Digitransit's rate limits.
    for (const [i, [a, b]] of pairs.entries()) {
      const at = `${a.day ?? today()}T${a.after ?? '09:00'}`;
      let res: LegResult;
      try {
        const r = await api<PlanResult>('/api/plan', { method: 'POST', body: JSON.stringify({ from: { lat: a.place.lat, lon: a.place.lon, name: a.place.name }, to: { lat: b.place.lat, lon: b.place.lon, name: b.place.name }, when: { type: 'depart', at }, prefs, lang: locale }) });
        const labels = labelItineraries(r.itineraries);
        const best = r.itineraries.find(x => labels.get(x.key)?.some(l => l.kind === 'recommended')) ?? r.itineraries[0];
        res = best ? { status: 'ok', it: best, source: r.source } : { status: 'none', note: r.issues.includes('OUTSIDE_SERVICE_PERIOD') ? t.trips.beyondTimetable : undefined };
      } catch (e) { res = { status: 'error', message: errorMessage(e, t) }; }
      setLegs(prev => prev.map((x, k) => (k === i ? res : x)));
    }
  };

  const done = legs.filter((l): l is Extract<LegResult, { status: 'ok' }> => l.status === 'ok');
  const scene = useMemo(() => {
    const s = sceneFor(null, stops[0]?.place ?? null, stops[stops.length - 1]?.place ?? null);
    const lines = done.flatMap(l => sceneFor(l.it, null, null).lines);
    return { ...s, lines, stops: stops.map((x, i) => ({ id: `t${i}`, lat: x.place.lat, lon: x.place.lon, mode: 'RAIL' as const, label: `${i + 1}. ${x.place.name}` })) };
  }, [stops, done]);
  usePublishScene(scene);

  const shareUrl = () => new URL(`/trips?t=${encodeTrip(trip)}`, window.location.origin).toString();
  const share = async () => {
    try { if (navigator.share) await navigator.share({ title: t.trips.title, url: shareUrl() }); else { await navigator.clipboard.writeText(shareUrl()); flash(t.journey.shared); } } catch { /* closed */ }
  };
  const calendar = () => {
    const events = done.map((l, i) => ({ uid: `${l.it.key}-${i}@via`, start: l.it.start, end: l.it.end, title: t.trips.leg(stops[i]!.place.name, stops[i + 1]!.place.name), url: shareUrl(),
      description: l.it.legs.filter(x => x.transit).map(x => `${formatClock(x.start.scheduled)} ${t.modes[x.mode]} ${x.route?.shortName ?? ''} ${x.from.name} → ${x.to.name}`).join('\n') }));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toICS(events)], { type: 'text/calendar' }));
    a.download = 'via-trip.ics';
    a.click();
  };
  const save = () => {
    const name = stops.map(s => s.place.name).join(' → ');
    write('multi', [{ id: crypto.randomUUID(), savedAt: new Date().toISOString(), name, trip }, ...savedMulti.filter(m => m.name !== name)].slice(0, 20));
    flash(t.journey.saved);
  };

  return (
    <section aria-labelledby="trips-h">
      <h1 id="trips-h" className="display" style={{ fontSize: 34, lineHeight: '38px' }}>{t.trips.title}</h1>
      <p className="muted" style={{ margin: '8px 0 16px' }}>{t.trips.intro}</p>

      <ol aria-label={t.trips.timeline}>
        {stops.map((s, i) => (
          <li key={`${s.place.name}-${i}`}>
            <div className="trip-stop">
              <span className="trip-num" aria-hidden="true">{i + 1}</span>
              <div>
                <p className="title" style={{ marginTop: 18 }}>{s.place.name}</p>
                {s.place.area && <p className="caption">{s.place.area}</p>}
                {i < stops.length - 1 && (
                  <div className="trip-dates when-inputs">
                    <label>{t.trips.day}<input type="date" value={s.day ?? today()} min={today()} onChange={e => setStops(stops.map((x, k) => (k === i ? { ...x, day: e.target.value } : x)))} /></label>
                    <label>{t.trips.leaveAfter}<input type="time" value={s.after ?? '09:00'} onChange={e => setStops(stops.map((x, k) => (k === i ? { ...x, after: e.target.value } : x)))} /></label>
                  </div>
                )}
              </div>
              <div className="trip-controls">
                <button type="button" className="btn-icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${t.trips.moveUp}: ${s.place.name}`}><Icon.up size={18} /></button>
                <button type="button" className="btn-icon" disabled={i === stops.length - 1} onClick={() => move(i, 1)} aria-label={`${t.trips.moveDown}: ${s.place.name}`}><Icon.down size={18} /></button>
                <button type="button" className="btn-icon" onClick={() => remove(i)} aria-label={`${t.trips.remove}: ${s.place.name}`}><Icon.close size={18} /></button>
              </div>
            </div>
            {i < stops.length - 1 && legs[i] && <TripLeg r={legs[i]!} from={s.place} to={stops[i + 1]!.place} />}
          </li>
        ))}
      </ol>

      <div style={{ margin: '12px 0' }}>
        <PlaceField label={t.trips.addCity} placeholder={t.trips.cityPlaceholder} value={adding} onChange={add} allowLocation />
      </div>

      {stops.length < 2 ? <p className="caption">{t.trips.needTwo}</p> : (
        <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={() => void plan()} disabled={legs.some(l => l.status === 'loading')}>
          {legs.some(l => l.status === 'loading') ? t.trips.planning : t.trips.plan}
        </button>
      )}
      {stops.length >= 2 && (
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-secondary btn-small" onClick={save}><Icon.saved size={18} />{t.trips.save}</button>
          <button type="button" className="btn btn-secondary btn-small" onClick={share}><Icon.share size={18} />{t.trips.share}</button>
          {done.length > 0 && <button type="button" className="btn btn-secondary btn-small" onClick={calendar}><Icon.calendar size={18} />{t.trips.calendar}</button>}
        </div>
      )}
      {removed && <div className="toast" role="status">{t.trips.removed(removed.stop.place.name)}<button type="button" className="btn-text" onClick={undo}>{t.trips.undo}</button></div>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </section>
  );
}

function TripLeg({ r, from, to }: { r: LegResult; from: Place; to: Place }) {
  const { t, locale } = useI18n();
  if (r.status === 'loading') return <div className="trip-leg"><div className="skeleton" style={{ height: 48 }} /><span className="sr-only">{t.states.loading}</span></div>;
  if (r.status === 'error') return <div className="trip-leg"><p className="alert">{r.message}</p></div>;
  if (r.status === 'none') return <div className="trip-leg"><p>{t.trips.noConnection}</p>{r.note && <p className="caption">{r.note}</p>}</div>;
  const it = r.it;
  const q = searchToParams({ from, to, when: { type: 'depart', at: toHelsinkiLocal(it.start).slice(0, 16) }, prefs: getItem('prefs') ?? DEFAULT_PREFS });
  q.set('i', it.key);
  return (
    <div className="trip-leg" style={{ borderLeftColor: 'var(--action)' }}>
      <p className="caption">{formatDay(it.start, locale)}</p>
      <p className="times" style={{ fontSize: 22, lineHeight: '26px' }}>{formatClock(it.start)}–{formatClock(it.end)} <span className="strong" style={{ fontFamily: 'var(--font-text)', fontSize: 15 }}>{durationText(it.duration, t)}</span></p>
      <div style={{ margin: '6px 0' }}><LegChain legs={it.legs} /></div>
      <Link href={`/?${q}` as never} className="caption">{t.trips.openLeg}</Link>
    </div>
  );
}

