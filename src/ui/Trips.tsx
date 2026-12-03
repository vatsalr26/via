'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { toICS } from '@/domain/ics';
import { labelItineraries } from '@/domain/ranking';
import { decodeTrip, encodeTrip, searchToParams, DEFAULT_PREFS, type MultiTrip, type TripStop } from '@/domain/share';
import { formatClock, formatDay, toHelsinkiLocal } from '@/domain/time';
import type { Itinerary, Place, PlanResult } from '@/domain/types';
import { api, isAbort } from '@/lib/api';
import { getItem, useStored, write } from '@/lib/storage';
import { errorMessage, LegChain } from './common';
import { Icon } from './icons';
import { useI18n } from './i18n';
import { useDebounced } from './hooks';
import { usePublishScene } from './map/store';
import { PlaceField } from './PlaceField';
import { durationText } from './Results';
import { sceneFor } from './Planner';

type LegResult = { status: 'loading' } | { status: 'ok'; it: Itinerary; source: string; relaxed?: string; ride?: boolean } | { status: 'none'; note?: string } | { status: 'error'; message: string };
type Stop = TripStop & { id: string };

const today = () => toHelsinkiLocal(Date.now()).slice(0, 10);
const addDays = (d: string, n: number) => toHelsinkiLocal(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).slice(0, 10);
const nightsBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
let seq = 0;
const newId = () => `s${Date.now().toString(36)}${(seq++).toString(36)}`;
// Initial ids must match between server and client render (hydration), so they are positional.
const withIds = (s: TripStop[]): Stop[] => s.map((x, i) => ({ ...x, id: `i${i}` }));
const legKey = (a: TripStop, b: TripStop) => `${a.place.lat},${a.place.lon}>${b.place.lat},${b.place.lon}@${a.day ?? today()}T${a.after ?? '09:00'}`;

/** Animates a state change with the View Transitions API where the browser has it. */
function animate(update: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (!d.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { update(); return; }
  d.startViewTransition(() => flushSync(update));
}

// Ready-made routes. Station coordinates from Digitransit geocoding, checked 2026-12-03.
const STATION = (name: string, label: string, lat: number, lon: number): Place => ({ name, label, kind: 'station', lat, lon });
const HEL = STATION('Helsinki', 'Helsinki Central railway station', 60.17075, 24.94145);
const STARTERS: { title: string; stops: Place[]; nights: number[] }[] = [
  { title: 'Helsinki → Tampere → Turku', nights: [2, 2], stops: [HEL, STATION('Tampere', 'Tampere railway station', 61.49855, 23.77278), STATION('Turku', 'Turku railway station', 60.45578, 22.26066)] },
  { title: 'Helsinki → Oulu → Rovaniemi', nights: [2, 3], stops: [HEL, STATION('Oulu', 'Oulu railway station', 65.01142, 25.48373), STATION('Rovaniemi', 'Rovaniemi railway station', 66.49818, 25.70497)] },
];

export function Trips() {
  const { t, locale } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const savedMulti = useStored('multi');
  const [stops, setStopsRaw] = useState<Stop[]>(() => withIds(decodeTrip(params.get('t'))?.stops ?? []));
  const [results, setResults] = useState<Record<string, LegResult>>({});
  const [removed, setRemoved] = useState<{ stop: Stop; index: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [adding, setAdding] = useState<Place | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const trip: MultiTrip = useMemo(() => ({ stops: stops.map(({ id: _id, ...s }) => { void _id; return s; }) }), [stops]);

  // Keep the URL shareable as the plan changes.
  useEffect(() => {
    const q = trip.stops.length ? `?t=${encodeTrip(trip)}` : '';
    router.replace(`/trips${q}` as never, { scroll: false });
  }, [trip, router]);

  const setStops = (s: Stop[]) => animate(() => setStopsRaw(s));

  /** The day to suggest for a new leg: the day after the last one set, or today. */
  const nextDay = (list: Stop[]) => {
    const last = [...list].reverse().find(s => s.day)?.day;
    return last ? addDays(last, 1) : today();
  };
  const add = (p: Place | null) => {
    if (!p) return;
    // The same place twice in a row would be a journey to nowhere.
    const last = stops[stops.length - 1];
    if (last && Math.abs(last.place.lat - p.lat) < 3e-4 && Math.abs(last.place.lon - p.lon) < 5e-4) { setAdding(null); flash(t.search.samePlace); return; }
    const list = stops.map((s, i) => (i === stops.length - 1 && !s.day ? { ...s, day: nextDay(stops), after: s.after ?? '09:00' } : s));
    setStops([...list, { place: p, id: newId() }]);
    setAdding(null);
  };
  const startWith = (st: (typeof STARTERS)[number]) => {
    let day = today();
    setStops(st.stops.map((p, i) => {
      const s: Stop = { place: p, id: newId() };
      if (i < st.stops.length - 1) { s.day = day; s.after = '09:00'; day = addDays(day, st.nights[i] ?? 1); }
      return s;
    }));
  };
  // Days and times belong to the journeys (positions), so moving a city keeps the dates in order.
  const move = (i: number, d: -1 | 1) => {
    const s = [...stops];
    const a = s[i]!, b = s[i + d]!;
    s[i] = { ...a, place: b.place, id: b.id };
    s[i + d] = { ...b, place: a.place, id: a.id };
    setStops(s);
  };
  const remove = (i: number) => { setRemoved({ stop: stops[i]!, index: i }); setStops(stops.filter((_, k) => k !== i)); };
  const undo = () => { if (!removed) return; const s = [...stops]; s.splice(removed.index, 0, removed.stop); setStops(s); setRemoved(null); };
  useEffect(() => { if (removed) { const id = setTimeout(() => setRemoved(null), 6000); return () => clearTimeout(id); } }, [removed]);
  const flash = (m: string) => { clearTimeout(toastTimer.current); setToast(m); toastTimer.current = setTimeout(() => setToast(null), 2500); };

  const setDay = (i: number, day: string) => {
    if (!day) return;
    // Later journeys can't be earlier than this one: push them along.
    setStopsRaw(stops.map((x, k) => (k === i ? { ...x, day } : k > i && k < stops.length - 1 && (x.day ?? '') < day ? { ...x, day } : x)));
  };
  const setAfter = (i: number, after: string) => { if (after) setStopsRaw(stops.map((x, k) => (k === i ? { ...x, after } : x))); };

  // Plan each journey automatically, one at a time (kind to Digitransit's limits). Results are
  // kept by journey, so reordering back or undoing does not ask again.
  const keys = useMemo(() => stops.slice(0, -1).map((s, i) => legKey(s, stops[i + 1]!)), [stops]);
  const wanted = useDebounced(keys.join('\n'), 450);
  useEffect(() => {
    const todo = wanted ? wanted.split('\n') : [];
    const ctrl = new AbortController();
    const prefs = getItem('prefs') ?? DEFAULT_PREFS;
    void (async () => {
      for (const k of todo) {
        if (ctrl.signal.aborted) return;
        if (results[k] && results[k].status !== 'error') continue;
        const [coords, at] = k.split('@') as [string, string];
        const [from, to] = coords.split('>').map(c => { const [lat, lon] = c.split(',').map(Number); return { lat: lat!, lon: lon! }; }) as [{ lat: number; lon: number }, { lat: number; lon: number }];
        let res: LegResult;
        const plan = (p: typeof prefs) => api<PlanResult>('/api/plan', { timeoutMs: 26_000, method: 'POST', signal: ctrl.signal, body: JSON.stringify({ from: { ...from, name: 'A' }, to: { ...to, name: 'B' }, when: { type: 'depart', at }, prefs: p, lang: locale }) });
        try {
          let r = await plan(prefs);
          // Options like "wheelchair accessible" can rule out every long-distance connection (operators'
          // accessibility data is patchy). Rather than a dead end, find one without them and say so.
          const strict = [prefs.wheelchair && t.prefs.wheelchair, prefs.fewerChanges && t.prefs.fewerChanges, prefs.lessWalking && t.prefs.lessWalking, prefs.modes.length > 0 && t.prefs.modes].filter(Boolean).join(', ');
          let relaxed: string | undefined;
          if (!r.itineraries.length && strict && !r.issues.includes('OUTSIDE_SERVICE_PERIOD')) {
            r = await plan({ ...prefs, wheelchair: false, fewerChanges: false, lessWalking: false, modes: [] });
            relaxed = strict;
          }
          const labels = labelItineraries(r.itineraries);
          const best = r.itineraries.find(x => labels.get(x.key)?.some(l => l.kind === 'recommended')) ?? r.itineraries[0];
          res = best ? { status: 'ok', it: best, source: r.source, relaxed, ride: r.issues.includes('NEEDS_RIDE') } : { status: 'none', note: r.issues.includes('OUTSIDE_SERVICE_PERIOD') ? t.trips.beyondTimetable : undefined };
        } catch (e) {
          if (isAbort(e)) return;
          res = { status: 'error', message: errorMessage(e, t) };
        }
        setResults(prev => ({ ...prev, [k]: res }));
      }
    })();
    return () => ctrl.abort();
    // `results` is read only to skip work already done; re-running on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, locale, t]);

  const legs: LegResult[] = keys.map(k => results[k] ?? { status: 'loading' });
  const done = legs.flatMap((l, i) => (l.status === 'ok' ? [{ ...l, i }] : []));
  const busy = legs.some(l => l.status === 'loading');

  const scene = useMemo(() => {
    // Numbered city pins only: separate start/end/you markers would stack on the same points.
    const lines = done.flatMap(l => sceneFor(l.it, null, null).lines);
    return { lines, stops: stops.map((x, i) => ({ id: `t${i}`, lat: x.place.lat, lon: x.place.lon, mode: 'RAIL' as const, label: `${i + 1}. ${x.place.name}`, num: String(i + 1), ends: i === 0 || i === stops.length - 1 })) };
    // `done` is derived from `results` and `keys`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, results, keys]);
  usePublishScene(scene);

  const shareUrl = () => new URL(`/trips?t=${encodeTrip(trip)}`, window.location.origin).toString();
  const share = async () => {
    try { if (navigator.share) await navigator.share({ title: t.trips.title, url: shareUrl() }); else { await navigator.clipboard.writeText(shareUrl()); flash(t.journey.shared); } } catch { /* closed */ }
  };
  const calendar = () => {
    const events = done.map(l => ({ uid: `${l.it.key}-${l.i}@via`, start: l.it.start, end: l.it.end, title: t.trips.leg(stops[l.i]!.place.name, stops[l.i + 1]!.place.name), url: shareUrl(),
      description: l.it.legs.filter(x => x.transit).map(x => `${formatClock(x.start.scheduled)} ${t.modes[x.mode]} ${x.route?.shortName ?? ''} ${x.from.name} → ${x.to.name}`).join('\n') }));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toICS(events)], { type: 'text/calendar' }));
    a.download = 'via-trip.ics';
    a.click();
  };
  const name = stops.map(s => s.place.name).join(' → ');
  const isSaved = savedMulti.some(m => m.name === name && encodeTrip(m.trip) === encodeTrip(trip));
  const save = () => {
    write('multi', [{ id: crypto.randomUUID(), savedAt: new Date().toISOString(), name, trip }, ...savedMulti.filter(m => m.name !== name)].slice(0, 20));
    flash(t.journey.saved);
  };

  const firstDay = stops[0]?.day;
  const lastLeg = done.length === keys.length && done.length ? done[done.length - 1]!.it : null;
  const lastDay = lastLeg ? toHelsinkiLocal(lastLeg.end).slice(0, 10) : [...stops].reverse().find(s => s.day)?.day;
  const days = firstDay && lastDay ? nightsBetween(firstDay, lastDay) + 1 : 0;

  return (
    <section aria-labelledby="trips-h" className="trips">
      <h1 id="trips-h" className="display" style={{ fontSize: 34, lineHeight: '38px' }}>{t.trips.title}</h1>
      <p className="muted" style={{ margin: '8px 0 16px' }}>{t.trips.intro}</p>

      {stops.length >= 2 && (
        <div className="trip-summary" aria-live="polite">
          <span className="trip-stat"><b>{stops.length}</b> {t.trips.cities}</span>
          {days > 0 && <span className="trip-stat"><b>{days}</b> {t.trips.days(days)}</span>}
          {firstDay && lastDay && <span className="caption">{formatDay(Date.parse(`${firstDay}T12:00:00Z`), locale)}{lastDay !== firstDay && <> – {formatDay(Date.parse(`${lastDay}T12:00:00Z`), locale)}</>}</span>}
        </div>
      )}

      {stops.length === 0 && (
        <div className="trip-starters">
          <h2 className="section">{t.trips.startWith}</h2>
          {STARTERS.map(st => (
            <button key={st.title} type="button" className="starter" onClick={() => startWith(st)}>
              <span className="starter-dots" aria-hidden="true">{st.stops.map((_, i) => <i key={i} />)}</span>
              <span><span className="strong" style={{ display: 'block' }}>{st.title}</span><span className="caption">{t.trips.starterHint(st.nights.reduce((a, b) => a + b, 0))}</span></span>
              <Icon.chevron size={18} />
            </button>
          ))}
        </div>
      )}

      {stops.length > 0 && (
        <ol className="trip-timeline" aria-label={t.trips.timeline}>
          {stops.map((s, i) => {
            const prev = i > 0 ? stops[i - 1] : undefined;
            const nights = prev?.day && s.day && i < stops.length - 1 ? nightsBetween(prev.day, s.day) : null;
            const leg = i < stops.length - 1 ? legs[i] : undefined;
            const prevLeg = i > 0 ? legs[i - 1] : undefined;
            const tooEarly = leg?.status === 'ok' && prevLeg?.status === 'ok' && prevLeg.it.end > leg.it.start;
            return (
              <li key={s.id} className="trip-item" style={{ viewTransitionName: `stop-${s.id}`, ['--i' as string]: i }}>
                <div className="trip-city">
                  <span className={`trip-num${i === 0 ? ' first' : i === stops.length - 1 ? ' last' : ''}`} aria-hidden="true">{i + 1}</span>
                  <div className="trip-city-text">
                    <p className="title">{s.place.name}</p>
                    <p className="caption">
                      {i === 0 ? t.trips.start : i === stops.length - 1 ? t.trips.end : nights !== null ? (nights > 0 ? t.trips.stayNights(nights) : t.trips.passThrough) : s.place.area}
                    </p>
                  </div>
                  <div className="trip-controls">
                    <button type="button" className="btn-icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${t.trips.moveUp}: ${s.place.name}`}><Icon.up size={18} /></button>
                    <button type="button" className="btn-icon" disabled={i === stops.length - 1} onClick={() => move(i, 1)} aria-label={`${t.trips.moveDown}: ${s.place.name}`}><Icon.down size={18} /></button>
                    <button type="button" className="btn-icon" onClick={() => remove(i)} aria-label={`${t.trips.remove}: ${s.place.name}`}><Icon.close size={18} /></button>
                  </div>
                </div>
                {leg && (
                  <div className={`trip-hop hop-${leg.status}`}>
                    <div className="trip-when">
                      <label><span className="caption">{s.place.kind === 'my-location' ? t.trips.leaveOnDay : t.trips.leaveOn(s.place.name)}</span>
                        <input type="date" value={s.day ?? today()} min={prev?.day ?? today()} onChange={e => setDay(i, e.target.value)} /></label>
                      <label><span className="caption">{t.trips.leaveAfter}</span>
                        <input type="time" value={s.after ?? '09:00'} onChange={e => setAfter(i, e.target.value)} /></label>
                    </div>
                    <TripLeg r={leg} from={s.place} to={stops[i + 1]!.place} />
                    {tooEarly && <p className="caption alert" role="status">{t.trips.beforeArrival(prev!.place.name, formatClock(prevLeg.it.end))}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <div className="trip-add">
        <PlaceField label={stops.length ? t.trips.addCity : t.trips.firstCity} placeholder={t.trips.cityPlaceholder} value={adding} onChange={add} allowLocation={stops.length === 0} />
      </div>

      {stops.length === 1 && <p className="caption">{t.trips.needTwo}</p>}
      {stops.length >= 2 && (
        <>
          <p className="caption" aria-live="polite" style={{ margin: '4px 0 12px' }}>{busy ? t.trips.planning : done.length === keys.length ? t.trips.allFound : ''}</p>
          <div className="btn-row">
            <button type="button" className="btn btn-secondary btn-small" onClick={save} disabled={isSaved}><Icon.saved size={18} />{isSaved ? t.journey.saved : t.trips.save}</button>
            <button type="button" className="btn btn-secondary btn-small" onClick={share}><Icon.share size={18} />{t.trips.share}</button>
            {done.length > 0 && <button type="button" className="btn btn-secondary btn-small" onClick={calendar}><Icon.calendar size={18} />{t.trips.calendar}</button>}
            <button type="button" className="btn btn-text btn-small" onClick={() => { setRemoved(null); setStops([]); }}>{t.trips.clear}</button>
          </div>
        </>
      )}
      {removed && <div className="toast" role="status">{t.trips.removed(removed.stop.place.name)}<button type="button" className="btn-text" onClick={undo}>{t.trips.undo}</button></div>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </section>
  );
}

function TripLeg({ r, from, to }: { r: LegResult; from: Place; to: Place }) {
  const { t, locale } = useI18n();
  if (r.status === 'loading') return <div className="trip-leg"><div className="skeleton" style={{ height: 44 }} /><span className="sr-only">{t.states.loading}</span></div>;
  if (r.status === 'error') return <div className="trip-leg"><p className="alert">{r.message}</p></div>;
  if (r.status === 'none') return <div className="trip-leg"><p>{t.trips.noConnection}</p>{r.note && <p className="caption">{r.note}</p>}</div>;
  const it = r.it;
  const prefs = getItem('prefs') ?? DEFAULT_PREFS;
  const q = searchToParams({ from, to, when: { type: 'depart', at: toHelsinkiLocal(it.start).slice(0, 16) }, prefs: r.relaxed ? { ...prefs, wheelchair: false, fewerChanges: false, lessWalking: false, modes: [] } : prefs });
  q.set('i', it.key);
  return (
    <Link href={`/?${q}` as never} className="trip-leg found">
      <span className="caption" style={{ display: 'block' }}>{formatDay(it.start, locale)}</span>
      <span className="times" style={{ fontSize: 22, lineHeight: '26px', display: 'block' }}>{formatClock(it.start)}–{formatClock(it.end)} <span className="strong" style={{ fontFamily: 'var(--font-text)', fontSize: 15 }}>{durationText(it.duration, t)}</span></span>
      <span style={{ display: 'block', margin: '6px 0' }}><LegChain legs={it.legs} /></span>
      {r.ride && <span className="caption" style={{ display: 'block', marginBottom: 6 }}>{t.states.needsRide}</span>}
      {r.relaxed && <span className="caption alert" style={{ display: 'block', marginBottom: 6 }}>{t.trips.relaxed(r.relaxed)}</span>}
      <span className="caption link-like">{t.trips.openLeg} →</span>
    </Link>
  );
}
