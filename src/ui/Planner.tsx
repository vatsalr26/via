'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decodePolyline } from '@/domain/polyline';
import { labelItineraries } from '@/domain/ranking';
import { freshness } from '@/domain/realtime';
import { DEFAULT_PREFS, paramsToSearch, searchToParams, type SearchState } from '@/domain/share';
import { formatClock, formatLongDate, toHelsinkiLocal } from '@/domain/time';
import type { Itinerary, Place, PlanResult, RoutingIssue } from '@/domain/types';
import { api, isAbort } from '@/lib/api';
import { getItem } from '@/lib/storage';
import { ErrorNotice, Notice, relaxedNames, Skeleton } from './common';
import { Icon, ModeIcon } from './icons';
import { useI18n } from './i18n';
import { useHydrated, useNow, useOnline } from './hooks';
import { JourneyActions, JourneyBody, LeaveHint } from './Journey';
import { LiveTrip } from './LiveTrip';
import { setSnap, usePublishScene, type Scene } from './map/store';
import { RouteRow } from './Results';
import { SearchForm } from './SearchForm';

type Status = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok' } | { kind: 'error'; error: unknown };

const NAV_KEYS = ['i', 'live'];
const searchKey = (q: URLSearchParams) => { const c = new URLSearchParams(q); NAV_KEYS.forEach(k => c.delete(k)); c.sort(); return c.toString(); };

export function sceneFor(it: Itinerary | null, from: Place | null, to: Place | null, others: Itinerary[] = []): Scene {
  const lines = [
    ...others.filter(o => o !== it).slice(0, 3).flatMap(o => o.legs.filter(l => l.geometry && l.transit).map((l, i) => ({ id: `${o.key}-${i}`, mode: l.mode, walk: false, dim: true, coords: decodePolyline(l.geometry!) }))),
    ...(it?.legs ?? []).filter(l => l.geometry).map((l, i) => ({ id: `sel-${i}`, mode: l.mode, walk: !l.transit, coords: decodePolyline(l.geometry!) })),
  ];
  const rides = it?.legs.filter(l => l.transit) ?? [];
  const stops = rides.flatMap((l, i) => [
    { id: `b${i}`, mode: l.mode, label: `${l.from.name}${l.route?.shortName ? ` · ${l.route.shortName}` : ''}`, lat: l.from.lat, lon: l.from.lon },
    ...(i === rides.length - 1 ? [{ id: `a${i}`, mode: l.mode, label: l.to.name, lat: l.to.lat, lon: l.to.lon }] : []),
  ]);
  return {
    lines, stops,
    from: from ? { lat: from.lat, lon: from.lon, label: from.name } : undefined,
    to: to ? { lat: to.lat, lon: to.lon, label: to.name } : undefined,
    you: from?.kind === 'my-location' ? { lat: from.lat, lon: from.lon } : undefined,
    vehicles: it ? {
      hslRoutes: [...new Set(rides.filter(l => l.feed?.startsWith('HSL') && l.route?.id).map(l => l.route!.id!))],
      foliLines: [...new Set(rides.filter(l => l.feed === 'FOLI' && l.route?.shortName).map(l => l.route!.shortName!))],
    } : undefined,
    bikesNear: from ? { lat: from.lat, lon: from.lon } : undefined,
  };
}

function issueText(issues: RoutingIssue[], t: ReturnType<typeof useI18n>['t']) {
  if (issues.includes('OUTSIDE_BOUNDS')) return t.states.outsideCoverage;
  if (issues.includes('OUTSIDE_SERVICE_PERIOD')) return t.states.outsideService;
  if (issues.includes('LOCATION_NOT_FOUND')) return t.states.locationNotFound;
  if (issues.includes('NO_STOPS_IN_RANGE')) return t.states.noStopsInRange;
  if (issues.includes('WALKING_BETTER_THAN_TRANSIT')) return t.states.walkingBetter;
  return t.states.noRouteNow;
}

export function Planner() {
  const { t, locale } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const online = useOnline();
  const now = useNow(15_000);

  // Saved options live on the device: read them only after hydration so server and client HTML match.
  const hydrated = useHydrated();
  const submitted = useMemo(() => paramsToSearch(new URLSearchParams(params.toString()), (hydrated && getItem('prefs')) || DEFAULT_PREFS), [params, hydrated]);
  const key = searchKey(new URLSearchParams(params.toString())) + (hydrated ? '' : '|ssr');
  const hasSearch = !!submitted.from && !!submitted.to;
  const selKey = params.get('i');
  const live = params.get('live') === '1';

  const [draft, setDraft] = useState<SearchState>(submitted);
  const [editing, setEditing] = useState(false);
  const [formKey, setFormKey] = useState(key);
  // Keep the form in step with the URL (back/forward, shared links): reset during render.
  if (formKey !== key) { setFormKey(key); setDraft(submitted); setEditing(false); }

  // One request per search; `nonce` re-runs the same search (retry, refresh).
  // State is only set from the response, and stale responses are cancelled.
  const search = `${key}|${locale}`;
  const [nonce, setNonce] = useState(0);
  const [res, setRes] = useState<{ search: string; nonce: number; result?: PlanResult; error?: unknown } | null>(null);
  const [paging, setPaging] = useState<'earlier' | 'later' | null>(null);
  const [pageError, setPageError] = useState<unknown>(null);

  const body = useCallback((s: SearchState, cursor?: { value: string; router: PlanResult['router']; direction: 'earlier' | 'later' }) => JSON.stringify({
    from: { lat: s.from!.lat, lon: s.from!.lon, name: s.from!.name },
    to: { lat: s.to!.lat, lon: s.to!.lon, name: s.to!.name },
    when: s.when, prefs: s.prefs, lang: locale, cursor,
  }), [locale]);

  useEffect(() => {
    if (!hasSearch || !hydrated) return;
    const c = new AbortController();
    api<PlanResult>('/api/plan', { timeoutMs: 26_000, method: 'POST', body: body(submitted), signal: c.signal })
      .then(r => setRes({ search, nonce, result: r }))
      .catch(e => { if (!isAbort(e) && !c.signal.aborted) setRes(prev => ({ search, nonce, error: e, result: prev?.search === search ? prev.result : undefined })); });
    return () => c.abort();
    // `search` covers the submitted search and language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, nonce, hasSearch, hydrated]);

  const plan = useCallback(() => setNonce(n => n + 1), []);
  const result = res?.search === search ? res.result ?? null : null;
  const loading = hasSearch && (res?.search !== search || res.nonce !== nonce);
  const error = !loading && res?.search === search ? res.error ?? pageError : pageError;
  const status: Status = loading ? { kind: 'loading' } : error ? { kind: 'error', error } : result ? { kind: 'ok' } : { kind: 'idle' };

  const more = async (direction: 'earlier' | 'later', silent = false) => {
    const cursor = direction === 'earlier' ? result?.earlier : result?.later;
    if (!result || !cursor) return;
    setPaging(direction);
    setPageError(null);
    try {
      const r = await api<PlanResult>('/api/plan', { timeoutMs: 26_000, method: 'POST', body: body(submitted, { value: cursor, router: result.router, direction }) });
      // Merge only into the search this page belongs to: a newer search may have started meanwhile.
      setRes(prev => {
        const cur = prev?.search === search && prev.nonce === nonce ? prev.result : undefined;
        if (!cur) return prev;
        const seen = new Set(cur.itineraries.map(i => i.key));
        const merged = [...cur.itineraries, ...r.itineraries.filter(i => !seen.has(i.key))].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
        return { search, nonce, result: { ...cur, itineraries: merged, earlier: direction === 'earlier' ? r.earlier : cur.earlier, later: direction === 'later' ? r.later : cur.later, fetchedAt: r.fetchedAt } };
      });
    } catch (e) { if (!silent) setPageError(e); }
    setPaging(null);
  };

  // Long-distance and rural searches often find only one or two departures in the first
  // window. Show them at once, then fetch the next page in the background (once per search).
  const topped = useRef('');
  useEffect(() => {
    if (!result || paging || result.itineraries.length >= 3 || !result.later || topped.current === `${search}|${nonce}`) return;
    topped.current = `${search}|${nonce}`;
    void more('later', true);
    // `more` reads the current result; re-running on it is guarded by `topped`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, paging, search, nonce]);

  const go = (s: SearchState, extra: Record<string, string> = {}) => {
    const q = searchToParams(s);
    Object.entries(extra).forEach(([k, v]) => q.set(k, v));
    router.push(`${path}?${q}` as never, { scroll: false });
  };
  const submit = () => {
    // Same search again (e.g. "leave now" later on): re-plan without a history entry.
    if (searchToParams(draft).toString() === searchToParams(submitted).toString()) { plan(); setEditing(false); return; }
    go(draft);
  };

  const list = useMemo(() => result?.itineraries ?? [], [result]);
  const labels = useMemo(() => labelItineraries(list, submitted.when.type === 'arrive'), [list, submitted.when.type]);
  const recommended = list.find(i => labels.get(i.key)?.some(l => l.kind === 'recommended')) ?? list[0] ?? null;
  const selected = selKey ? list.find(i => i.key === selKey) ?? null : null;
  const stale = result ? freshness(result.fetchedAt, now) === 'stale' : false;

  const scene = useMemo(() => sceneFor(selected ?? recommended, submitted.from, submitted.to, selected ? [] : list),
    [selected, recommended, submitted.from, submitted.to, list]);
  usePublishScene(scene);
  // A new search or route brings the list back to half height on phones.
  useEffect(() => { setSnap('half'); }, [key, selKey]);

  // ---- Journey and live trip ----
  if (hasSearch && selKey) {
    if (!selected) {
      return (
        <section>
          <BackLink onClick={() => go(submitted)} label={t.journey.back} />
          {status.kind === 'loading' || status.kind === 'idle' ? <Skeleton rows={2} /> : status.kind === 'error' ? <ErrorNotice error={status.error} onRetry={plan} /> : <Notice title={t.journey.title}><p>{t.states.noRouteNow}</p></Notice>}
        </section>
      );
    }
    if (live) return <LiveTrip initial={selected} router={result!.router} destination={submitted.to!} prefs={submitted.prefs} onEnd={() => go(submitted, { i: selected.key })} />;
    const shareQ = searchToParams(submitted);
    return (
      <section aria-labelledby="journey-h">
        <BackLink onClick={() => router.back()} label={t.journey.back} />
        <h1 id="journey-h" className="title" style={{ marginBottom: 8 }}>{submitted.from!.name} → {submitted.to!.name}</h1>
        <LeaveHint it={selected} />
        {stale && <StaleNotice at={result!.fetchedAt} onRefresh={plan} />}
        <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={() => go(submitted, { i: selected.key, live: '1' })}>
          <Icon.live size={20} />{t.journey.start}
        </button>
        <JourneyActions it={selected} from={submitted.from!.name} to={submitted.to!.name} shareUrl={`/?${shareQ}`}
          saveData={{ search: { from: submitted.from, to: submitted.to, when: submitted.when, prefs: submitted.prefs }, itinerary: selected, router: result!.router, source: result!.source }} />
        <JourneyBody it={selected} destination={submitted.to!.name} />
        <p className="caption">{t.results.dataFrom(result!.source)} · {t.results.updated(formatClock(result!.fetchedAt))}</p>
      </section>
    );
  }

  // ---- Home and results ----
  return (
    <>
      {!hasSearch && (
        <header style={{ marginBottom: 16 }}>
          <h1 className="display">{t.home.title}</h1>
          <p className="muted" style={{ marginTop: 8 }}>{t.home.whatYouCanDo}</p>
        </header>
      )}
      {!online && <Notice tone="alert" actions={<Link href="/saved" className="btn btn-secondary btn-small">{t.states.offlineAction}</Link>}><p>{t.states.offline}</p></Notice>}
      {hasSearch && <h1 className="sr-only">{submitted.from!.name} → {submitted.to!.name}</h1>}
      {hasSearch && !editing ? (
        <button type="button" className="field-box" style={{ width: '100%', textAlign: 'left', marginBottom: 8 }} onClick={() => setEditing(true)}>
          <span className="field-text">
            <span className="sr-only">{t.common.edit}: </span>
            <span className="strong" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{submitted.from!.name} → {submitted.to!.name}</span>
            <span className="caption">{submitted.when.type === 'now' ? t.when.now : `${submitted.when.type === 'depart' ? t.when.depart : t.when.arrive} ${submitted.when.at.slice(11)} · ${submitted.when.at.slice(8, 10)}.${submitted.when.at.slice(5, 7)}.`}</span>
          </span>
          <Icon.search size={20} />
        </button>
      ) : (
        <SearchForm value={draft} onChange={setDraft} onSubmit={submit} busy={status.kind === 'loading'} onCancel={hasSearch ? () => { setDraft(submitted); setEditing(false); } : undefined} />
      )}

      {!hasSearch && <HomeSections onPick={(from, to) => go({ ...draft, from, to })} />}

      {hasSearch && (
        <section aria-labelledby="results-h" aria-busy={status.kind === 'loading'} style={{ marginTop: 16 }}>
          <div className="route-line">
            <h2 id="results-h" className="title">{t.results.title}</h2>
            {result && <span className="caption">{t.results.updated(formatClock(result.fetchedAt))}</span>}
          </div>
          {status.kind === 'loading' && !result && <Skeleton />}
          {status.kind === 'error' && <ErrorNotice error={status.error} onRetry={plan} />}
          {result && stale && <StaleNotice at={result.fetchedAt} onRefresh={plan} />}
          {result && <ResultList result={result} labels={labels} onOpen={i => go(submitted, { i: i.key })} onMore={more} paging={paging} searchAt={submitted.when} />}
          {result && <p className="caption" style={{ marginTop: 8 }}>{t.results.dataFrom(result.source)}</p>}
        </section>
      )}
    </>
  );
}

function BackLink({ onClick, label }: { onClick: () => void; label: string }) {
  return <div className="journey-head"><button type="button" className="btn-text" onClick={onClick}><Icon.back size={18} />{label}</button></div>;
}

function StaleNotice({ at, onRefresh }: { at: string; onRefresh: () => void }) {
  const { t } = useI18n();
  return <Notice actions={<button type="button" className="btn btn-secondary btn-small" onClick={onRefresh}>{t.results.refresh}</button>}><p>{t.results.stale(formatClock(at))}</p></Notice>;
}

function ResultList({ result, labels, onOpen, onMore, paging, searchAt }: {
  result: PlanResult; labels: Map<string, import('@/domain/ranking').Label[]>; onOpen: (i: Itinerary) => void; onMore: (d: 'earlier' | 'later') => void; paging: 'earlier' | 'later' | null; searchAt: SearchState['when'];
}) {
  const { t, locale } = useI18n();
  const list = result.itineraries;
  const walkingBetter = result.issues.includes('WALKING_BETTER_THAN_TRANSIT');
  if (!list.length) {
    const hasLater = !!result.later;
    return (
      <Notice title={issueText(result.issues, t)} actions={<>
        {hasLater && <button type="button" className="btn btn-secondary btn-small" onClick={() => onMore('later')}>{t.states.tryLater}</button>}
        {!result.issues.includes('OUTSIDE_BOUNDS') && <TomorrowLink />}
        <a className="btn btn-text" href="https://opas.matka.fi/" target="_blank" rel="noopener noreferrer">{t.states.officialPlanner}</a>
      </>}>
        {searchAt.type !== 'now' && <p className="caption">{`${searchAt.type === 'arrive' ? t.when.arrive : t.when.depart} ${formatLongDate(`${searchAt.at.slice(0, 10)}T12:00:00Z`, locale)} ${searchAt.at.slice(11, 16)}`}</p>}
      </Notice>
    );
  }
  return (
    <>
      {walkingBetter && <Notice><p>{t.states.walkingBetter}</p></Notice>}
      {result.relaxed?.length ? <Notice tone="alert"><p>{t.states.relaxed(relaxedNames(result.relaxed, t))}</p></Notice> : null}
      {result.issues.includes('NEEDS_RIDE') && <Notice><p>{t.states.needsRide}</p></Notice>}
      <div className="pager">
        <button type="button" className="btn-text" disabled={!result.earlier || !!paging} onClick={() => onMore('earlier')}>{paging === 'earlier' ? t.results.loadingMore : <><Icon.up size={16} />{t.results.earlier}</>}</button>
      </div>
      <p className="sr-only" aria-live="polite">{t.results.count(list.length)}</p>
      <ul className="rows">
        {list.map(it => <li key={it.key}><RouteRow it={it} labels={labels.get(it.key) ?? []} onOpen={() => onOpen(it)} /></li>)}
      </ul>
      <div className="pager">
        <button type="button" className="btn-text" disabled={!result.later || !!paging} onClick={() => onMore('later')}>{paging === 'later' ? t.results.loadingMore : <><Icon.down size={16} />{t.results.later}</>}</button>
      </div>
    </>
  );
}

function TomorrowLink() {
  const { t } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const go = () => {
    const q = new URLSearchParams(params.toString());
    q.delete('arrive');
    q.set('depart', `${toHelsinkiLocal(Date.now() + 86_400_000).slice(0, 10)}T07:00`);
    router.push(`/?${q}` as never);
  };
  return <button type="button" className="btn btn-secondary btn-small" onClick={go}>{t.states.tryTomorrow}</button>;
}

// Real places for the examples. Coordinates from Digitransit geocoding, checked 2026-12-03.
const EXAMPLES: { from: Place; to: Place }[] = [
  { from: { name: 'Helsinki Airport', label: 'Helsinki Airport, Vantaa', kind: 'airport', lat: 60.31893, lon: 24.9683 }, to: { name: 'Kamppi', label: 'Kamppi, Helsinki', kind: 'area', lat: 60.16902, lon: 24.93236 } },
  { from: { name: 'Tikkurila', label: 'Tikkurila railway station, Vantaa', kind: 'station', lat: 60.29217, lon: 25.04406 }, to: { name: 'Helsinki Central', label: 'Helsinki Central railway station', kind: 'station', lat: 60.17075, lon: 24.94145 } },
  { from: { name: 'Helsinki', label: 'Helsinki Central railway station', kind: 'station', lat: 60.17075, lon: 24.94145 }, to: { name: 'Tampere', label: 'Tampere railway station', kind: 'station', lat: 61.49855, lon: 23.77278 } },
  { from: { name: 'Turku Market Square', label: 'Kauppatori, Turku', kind: 'stop', lat: 60.45169, lon: 22.26669 }, to: { name: 'Turku Airport', label: 'Turku Airport', kind: 'airport', lat: 60.51109, lon: 22.27421 } },
];

function HomeSections({ onPick }: { onPick: (from: Place, to: Place) => void }) {
  const { t } = useI18n();
  return (
    <>
      <section className="home-section" aria-labelledby="ex-h">
        <h2 id="ex-h" className="section">{t.home.examples}</h2>
        <ul className="rows">
          {EXAMPLES.map((e, i) => (
            <li key={i}>
              <button type="button" className="example" onClick={() => onPick(e.from, e.to)}>
                <span className="ex-icon" aria-hidden="true"><ModeIcon mode={e.from.kind === 'airport' ? 'AIRPLANE' : i === 2 ? 'RAIL' : 'BUS'} size={20} /></span>
                <span className="ex-text"><span className="ex-title" style={{ display: 'block' }}>{e.from.name} → {e.to.name}</span></span>
                <Icon.chevron size={18} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="home-section" aria-label={t.home.more}>
        <div className="shortcuts">
          <Link href="/departures?near=1" className="shortcut">
            <span className="shortcut-icon" aria-hidden="true"><Icon.locate size={22} /></span>
            <span className="strong">{t.home.nearby}</span>
            <span className="caption">{t.home.nearbyShort}</span>
          </Link>
          <Link href="/trips" className="shortcut">
            <span className="shortcut-icon" aria-hidden="true"><Icon.map size={22} /></span>
            <span className="strong">{t.home.multiCity}</span>
            <span className="caption">{t.home.multiCityHint}</span>
          </Link>
        </div>
      </section>
    </>
  );
}

