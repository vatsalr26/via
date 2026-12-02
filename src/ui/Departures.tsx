'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { freshness } from '@/domain/realtime';
import { formatClock, minutesUntil } from '@/domain/time';
import type { Departure, DeparturesResult, LatLon, Place, ServiceAlert } from '@/domain/types';
import { api, isAbort } from '@/lib/api';
import { toggleFavStop, useStored } from '@/lib/storage';
import { ErrorNotice, ExternalLink, LineBadge, Notice, Skeleton } from './common';
import { Icon } from './icons';
import { useI18n } from './i18n';
import { requestLocation, useNow } from './hooks';
import { usePublishScene, type Scene } from './map/store';
import { PlaceField } from './PlaceField';

const REFRESH_MS = 30_000;

/** Fetches on mount and every 30 s while the page is visible. Cancels stale requests. */
function usePolled<T>(url: string | null) {
  const [tick, setTick] = useState(0);
  const reqKey = url ? `${url}#${tick}` : null;
  const [res, setRes] = useState<{ key: string; url: string; data: T | null; error: unknown } | null>(null);
  useEffect(() => {
    if (!url || !reqKey) return;
    const ctrl = new AbortController();
    api<T>(url, { signal: ctrl.signal })
      .then(d => setRes({ key: reqKey, url, data: d, error: null }))
      .catch(e => { if (!isAbort(e)) setRes(r => ({ key: reqKey, url, data: r?.url === url ? r.data : null, error: e })); });
    const timer = setTimeout(() => { if (!document.hidden) setTick(x => x + 1); }, REFRESH_MS);
    const vis = () => { if (!document.hidden) setTick(x => x + 1); };
    document.addEventListener('visibilitychange', vis);
    return () => { ctrl.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', vis); };
  }, [url, reqKey]);
  const same = res?.url === url;
  return { data: same ? res!.data : null, error: same ? res!.error : null, loading: !!reqKey && res?.key !== reqKey, refresh: useCallback(() => setTick(x => x + 1), []) };
}

export function DepartureRow({ d, showStop, now }: { d: Departure; showStop?: boolean; now: number }) {
  const { t } = useI18n();
  const m = minutesUntil(d.at, now);
  const cancelled = d.status === 'cancelled';
  const late = d.delaySec != null && d.delaySec >= 120;
  return (
    <div className="dep">
      <LineBadge mode={d.mode} line={d.line} />
      <div style={{ minWidth: 0 }}>
        <p className={`dep-head${cancelled ? ' strike' : ''}`}>{d.headsign}</p>
        <p className="caption">
          {showStop && d.stop.distance != null ? t.departures.from(d.stop.name, Math.round(d.stop.distance)) : d.stop.name}
          {d.stop.platform ? ` · ${t.departures.platform(d.stop.platform)}` : ''}
        </p>
      </div>
      <div className="dep-when">
        <p className="min">{cancelled ? '—' : t.departures.minutes(m)}</p>
        <p className="caption">
          {cancelled ? <span className="alert">{t.journey.cancelled}</span>
            : d.status === 'live' ? <span className={late ? 'alert' : 'ok'}>{formatClock(d.at)}{late ? ` +${Math.round(d.delaySec! / 60)}` : ''}</span>
              : <span>{formatClock(d.at)}<span className="sr-only"> {t.journey.scheduled}</span></span>}
        </p>
      </div>
    </div>
  );
}

function AlertList({ alerts }: { alerts: ServiceAlert[] }) {
  const { t } = useI18n();
  if (!alerts.length) return null;
  return (
    <section aria-labelledby="alerts-h" className="notice alert" style={{ display: 'block' }}>
      <h2 id="alerts-h" className="strong" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 15 }}><Icon.alert size={18} />{t.journey.alerts}</h2>
      {alerts.slice(0, 5).map(a => (
        <div key={a.id} className="alert-item">
          <p className="strong">{a.header}</p>
          {a.description && a.description !== a.header && <p className="caption" style={{ color: 'var(--ink)' }}>{a.description}</p>}
          {a.url && /^https:\/\//.test(a.url) && <ExternalLink href={a.url} className="caption">{t.journey.moreInfo}</ExternalLink>}
        </div>
      ))}
    </section>
  );
}

function Freshness({ at, onRefresh, loading }: { at: string; onRefresh: () => void; loading: boolean }) {
  const { t } = useI18n();
  const now = useNow(10_000);
  const stale = freshness(at, now) === 'stale';
  return (
    <div className="route-line" style={{ margin: '4px 0 8px' }}>
      <span className={`caption${stale ? ' alert' : ''}`}>{stale ? t.results.stale(formatClock(at)) : t.results.updated(formatClock(at))}</span>
      <button type="button" className="btn-text btn-small" onClick={onRefresh} disabled={loading}>{loading ? t.common.loading : t.departures.refresh}</button>
    </div>
  );
}

export function NearbyDepartures() {
  const { t, locale } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const [pos, setPos] = useState<LatLon | null>(null);
  // The home page link (?near=1) is an explicit request for location, so start locating at once.
  const asked = params.get('near') === '1';
  const [geo, setGeo] = useState<'idle' | 'locating' | 'denied' | 'unavailable'>(asked ? 'locating' : 'idle');
  const tab = params.get('tab') === 'fav' ? 'fav' : 'near';
  const now = useNow(15_000);
  const favs = useStored('stops');

  const settle = useCallback((g: Awaited<ReturnType<typeof requestLocation>>) => {
    if (g.status === 'ok') { setPos(g.pos); setGeo('idle'); } else setGeo(g.status === 'denied' ? 'denied' : 'unavailable');
  }, []);
  const locate = () => { setGeo('locating'); void requestLocation().then(settle); };
  useEffect(() => { if (asked) void requestLocation().then(settle); }, [asked, settle]);

  const url = pos && tab === 'near' ? `/api/departures?lat=${pos.lat.toFixed(5)}&lon=${pos.lon.toFixed(5)}&lang=${locale}` : null;
  const { data, error, loading, refresh } = usePolled<DeparturesResult>(url);
  const list = useMemo(() => (data?.departures ?? []).filter(d => minutesUntil(d.at, now) >= -1).slice(0, 30), [data, now]);

  const scene = useMemo<Scene | null>(() => (pos ? {
    lines: [], you: pos,
    stops: (data?.stops ?? []).slice(0, 12).map(s => ({ id: s.id, lat: s.lat, lon: s.lon, mode: s.modes[0] ?? 'BUS', label: s.name, href: `/stops/${encodeURIComponent(s.id)}` })),
    bikesNear: pos,
  } : { lines: [], stops: favs.map(s => ({ id: s.id, lat: s.lat, lon: s.lon, mode: 'BUS' as const, label: s.name, href: `/stops/${encodeURIComponent(s.id)}` })) }), [pos, data, favs]);
  usePublishScene(scene);

  const pickStop = (p: Place | null) => { if (p?.stopId) router.push(`/stops/${encodeURIComponent(p.stopId)}` as never); };

  return (
    <section aria-labelledby="dep-h">
      <h1 id="dep-h" className="display" style={{ fontSize: 34, lineHeight: '38px' }}>{t.departures.title}</h1>
      <div style={{ marginTop: 16 }}>
        <PlaceField label={t.departures.findStop} placeholder={t.departures.findStop} value={null} onChange={pickStop} allowLocation={false} stopsOnly />
      </div>
      <nav className="tabs" aria-label={t.departures.title}>
        <Link aria-current={tab === 'near' ? 'page' : undefined} href="/departures" replace>{t.departures.nearby}</Link>
        <Link aria-current={tab === 'fav' ? 'page' : undefined} href="/departures?tab=fav" replace>{t.departures.favourites}</Link>
      </nav>

      {tab === 'fav' ? (
        favs.length ? (
          <ul className="rows">{favs.map(s => (
            <li key={s.id}><Link href={`/stops/${encodeURIComponent(s.id)}` as never} className="example" style={{ textDecoration: 'none', color: 'inherit' }}>
              <span className="ex-icon" aria-hidden="true"><Icon.star size={18} filled /></span>
              <span className="ex-text"><span className="ex-title" style={{ display: 'block' }}>{s.name}</span>{s.code && <span className="caption">{t.journey.stopCode(s.code)}</span>}</span>
              <Icon.chevron size={18} />
            </Link></li>
          ))}</ul>
        ) : <Notice><p>{t.departures.noFavourites}</p></Notice>
      ) : !pos ? (
        <>
          {geo === 'denied' && <Notice tone="alert"><p>{t.states.locationDenied}</p></Notice>}
          {geo === 'unavailable' && <Notice tone="alert"><p>{t.states.locationUnavailable}</p></Notice>}
          <p className="muted" style={{ margin: '8px 0 12px' }}>{t.home.nearbyHint}</p>
          <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={locate} disabled={geo === 'locating'}>
            <Icon.locate size={20} />{geo === 'locating' ? t.place.locating : t.home.showNearby}
          </button>
        </>
      ) : (
        <>
          {error ? <ErrorNotice error={error} onRetry={refresh} /> : null}
          {!data && loading && <Skeleton rows={4} />}
          {data && <Freshness at={data.fetchedAt} onRefresh={refresh} loading={loading} />}
          {data && <AlertList alerts={data.alerts} />}
          {data && !list.length && <Notice><p>{t.departures.noneSoon}</p></Notice>}
          {list.length > 0 && <ul className="rows" aria-label={t.departures.nearby}>{list.map((d, i) => <li key={`${d.tripId ?? i}-${d.stop.id}`}><DepartureRow d={d} showStop now={now} /></li>)}</ul>}
          {data && <p className="caption" style={{ marginTop: 8 }}>{t.results.dataFrom(data.source)}</p>}
        </>
      )}
    </section>
  );
}

export function StopDepartures({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const now = useNow(15_000);
  const favs = useStored('stops');
  const { data, error, loading, refresh } = usePolled<DeparturesResult & { name: string; lat: number; lon: number }>(`/api/stops/${encodeURIComponent(id)}?lang=${locale}`);
  const fav = favs.some(s => s.id === id);
  const list = useMemo(() => (data?.departures ?? []).filter(d => minutesUntil(d.at, now) >= -1).slice(0, 40), [data, now]);
  const code = data?.stops[0]?.code;
  const scene = useMemo<Scene | null>(() => (data ? { lines: [], stops: [{ id, lat: data.lat, lon: data.lon, mode: data.stops[0]?.modes[0] ?? data.departures[0]?.mode ?? 'BUS', label: data.name }], focus: [{ lat: data.lat, lon: data.lon }] } : null), [data, id]);
  usePublishScene(scene);

  return (
    <section aria-labelledby="stop-h">
      <div className="journey-head"><Link href="/departures" className="btn-text" style={{ display: 'inline-flex', alignItems: 'center' }}><Icon.back size={18} />{t.departures.title}</Link></div>
      <div className="stop-head">
        <div>
          <h1 id="stop-h" className="display" style={{ fontSize: 30, lineHeight: '34px' }}>{data?.name ?? t.departures.stop}</h1>
          {code && <p className="caption">{t.journey.stopCode(code)}</p>}
        </div>
        {data && (
          <button type="button" className="btn-icon" aria-pressed={fav} aria-label={fav ? t.departures.unfavourite : t.departures.favourite} title={fav ? t.departures.unfavourite : t.departures.favourite}
            onClick={() => toggleFavStop({ id, name: data.name, code, lat: data.lat, lon: data.lon })}>
            <Icon.star size={24} filled={fav} />
          </button>
        )}
      </div>
      {error ? <ErrorNotice error={error} onRetry={refresh} /> : null}
      {!data && loading && <Skeleton rows={4} />}
      {data && <Freshness at={data.fetchedAt} onRefresh={refresh} loading={loading} />}
      {data && <AlertList alerts={data.alerts} />}
      {data && !list.length && <Notice><p>{t.departures.noneStop}</p></Notice>}
      {list.length > 0 && <ul className="rows">{list.map((d, i) => <li key={`${d.tripId ?? i}-${d.at}`}><DepartureRow d={d} now={now} /></li>)}</ul>}
      {data && <p className="caption" style={{ marginTop: 8 }}>{t.results.dataFrom(data.source)}</p>}
    </section>
  );
}
