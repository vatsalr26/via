'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { DEFAULT_PREFS, encodeTrip, searchToParams } from '@/domain/share';
import { formatClock, formatDay } from '@/domain/time';
import { removeTrip, retag, savePlace, toggleFavStop, useStored, write } from '@/lib/storage';
import { LegChain, Notice } from './common';
import { Icon } from './icons';
import { useI18n } from './i18n';
import { JourneyBody, LeaveHint } from './Journey';
import { usePublishScene } from './map/store';
import { sceneFor } from './Planner';
import { durationText } from './Results';

/** Everything here comes from this device's storage, so it works offline. */
export function Saved() {
  const { t, locale } = useI18n();
  const params = useSearchParams();
  const trips = useStored('trips');
  const multi = useStored('multi');
  const places = useStored('places');
  const stops = useStored('stops');
  const recent = useStored('recent');
  const open = params.get('trip');
  const trip = open ? trips.find(x => x.id === open) : undefined;

  const scene = useMemo(() => (trip ? sceneFor(trip.itinerary, trip.search.from, trip.search.to) : { lines: [], stops: [] }), [trip]);
  usePublishScene(scene);

  if (trip) {
    const live = `/?${searchToParams({ ...trip.search, from: trip.search.from, to: trip.search.to })}`;
    return (
      <section aria-labelledby="saved-trip-h">
        <div className="journey-head"><Link href="/saved" className="btn-text" style={{ display: 'inline-flex', alignItems: 'center' }}><Icon.back size={18} />{t.saved.title}</Link></div>
        <p className="tag">{t.pwa.offlineSaved}</p>
        <h1 id="saved-trip-h" className="title" style={{ margin: '4px 0 8px' }}>{trip.search.from?.name} → {trip.search.to?.name}</h1>
        <Notice><p>{t.saved.savedAt(`${formatDay(trip.savedAt, locale)} ${formatClock(trip.savedAt)}`)}</p></Notice>
        <LeaveHint it={trip.itinerary} />
        <Link href={live as never} className="btn btn-primary" style={{ width: '100%' }}>{t.saved.replan}</Link>
        <div style={{ marginTop: 16 }}><JourneyBody it={trip.itinerary} destination={trip.search.to?.name ?? ''} /></div>
        <p className="caption">{t.results.dataFrom(trip.source)}</p>
      </section>
    );
  }

  const empty = !trips.length && !multi.length && !places.length && !stops.length && !recent.length;
  return (
    <section aria-labelledby="saved-h">
      <h1 id="saved-h" className="display" style={{ fontSize: 34, lineHeight: '38px' }}>{t.saved.title}</h1>
      <p className="caption" style={{ marginTop: 8 }}>{t.saved.deviceOnly}</p>
      {empty && <Notice><p>{t.saved.none}</p></Notice>}

      {trips.length > 0 && <>
        <h2 className="section">{t.saved.trips}</h2>
        <ul className="rows">{trips.map(s => (
          <li key={s.id} className="route-line" style={{ padding: '12px 0' }}>
            <Link href={`/saved?trip=${s.id}` as never} style={{ color: 'inherit', textDecoration: 'none', flex: 1, minWidth: 0 }}>
              <span className="caption">{t.saved.offlineCopy} · {formatDay(s.itinerary.start, locale)}</span>
              <span className="strong" style={{ display: 'block' }}>{s.search.from?.name} → {s.search.to?.name}</span>
              <span className="times" style={{ fontSize: 20, lineHeight: '24px', display: 'block' }}>{formatClock(s.itinerary.start)}–{formatClock(s.itinerary.end)} <span className="caption">{durationText(s.itinerary.duration, t)}</span></span>
              <span style={{ display: 'block', marginTop: 4 }}><LegChain legs={s.itinerary.legs} /></span>
            </Link>
            <button type="button" className="btn-icon" aria-label={`${t.saved.remove}: ${s.search.from?.name} → ${s.search.to?.name}`} onClick={() => removeTrip(s.id)}><Icon.close size={18} /></button>
          </li>
        ))}</ul>
      </>}

      {multi.length > 0 && <>
        <h2 className="section">{t.trips.title}</h2>
        <ul className="rows">{multi.map(m => (
          <li key={m.id} className="route-line" style={{ padding: '8px 0' }}>
            <Link href={`/trips?t=${encodeTrip(m.trip)}` as never} className="strong" style={{ color: 'inherit', flex: 1 }}>{m.name}</Link>
            <button type="button" className="btn-icon" aria-label={`${t.saved.remove}: ${m.name}`} onClick={() => write('multi', multi.filter(x => x.id !== m.id))}><Icon.close size={18} /></button>
          </li>
        ))}</ul>
      </>}

      {stops.length > 0 && <>
        <h2 className="section">{t.saved.stops}</h2>
        <ul className="rows">{stops.map(s => (
          <li key={s.id} className="route-line" style={{ padding: '8px 0' }}>
            <Link href={`/stops/${encodeURIComponent(s.id)}` as never} style={{ color: 'inherit', flex: 1 }}><span className="strong">{s.name}</span>{s.code && <span className="caption"> · {s.code}</span>}</Link>
            <button type="button" className="btn-icon" aria-label={`${t.departures.unfavourite}: ${s.name}`} onClick={() => toggleFavStop(s)}><Icon.star size={20} filled /></button>
          </li>
        ))}</ul>
      </>}

      {places.length > 0 && <>
        <h2 className="section">{t.saved.places}</h2>
        <ul className="rows">{places.map((p, i) => (
          <li key={i} className="route-line" style={{ padding: '8px 0', gap: 8 }}>
            <Link href={`/?${searchToParams({ from: null, to: p, when: { type: 'now' }, prefs: DEFAULT_PREFS })}` as never} style={{ color: 'inherit', flex: 1, minWidth: 0 }}>
              <span className="sr-only">{t.saved.goHere}: </span><span className="strong">{p.tag ? (p.tag === 'home' ? t.saved.home : t.saved.work) : p.name}</span><span className="caption" style={{ display: 'block' }}>{p.label}</span>
            </Link>
            <select
              className="tag-select" value={p.tag ?? ''} aria-label={`${t.saved.label}: ${p.name}`}
              onChange={e => write('places', retag(places, i, e.target.value as '' | 'home' | 'work'))}
            >
              <option value="">{t.saved.noLabel}</option>
              <option value="home">{t.saved.home}</option>
              <option value="work">{t.saved.work}</option>
            </select>
            <button type="button" className="btn-icon" aria-label={`${t.saved.remove}: ${p.name}`} onClick={() => write('places', places.filter((_, k) => k !== i))}><Icon.close size={18} /></button>
          </li>
        ))}</ul>
      </>}

      {recent.length > 0 && <>
        <h2 className="section">{t.saved.recent}</h2>
        <ul className="rows">{recent.map((p, i) => (
          <li key={i} className="route-line" style={{ padding: '8px 0' }}>
            <span><span className="strong">{p.name}</span>{p.area && <span className="caption" style={{ display: 'block' }}>{p.area}</span>}</span>
            <button type="button" className="btn-text btn-small" onClick={() => savePlace({ ...p })}>{t.saved.addPlace}</button>
          </li>
        ))}</ul>
        <button type="button" className="btn btn-text" style={{ paddingLeft: 0 }} onClick={() => write('recent', [])}>{t.saved.clearRecent}</button>
      </>}
    </section>
  );
}
