'use client';
import { useState } from 'react';
import { formatMoney, summariseFares, ticketAdvice } from '@/domain/fares';
import { toICS } from '@/domain/ics';
import { bestTime, formatClock, formatLongDate, minutesUntil } from '@/domain/time';
import type { Itinerary, Leg, TimePoint } from '@/domain/types';
import { saveTrip, useStored, type SavedTrip } from '@/lib/storage';
import { Alerts } from './Alerts';
import { ExternalLink, LineBadge, Notice } from './common';
import { Icon, ModeIcon } from './icons';
import { useI18n } from './i18n';
import { useNow } from './hooks';
import { modeVar } from './modes';
import { durationText, statusLine } from './Results';

export function TimeShown({ tp, strong }: { tp: TimePoint; strong?: boolean }) {
  const { t } = useI18n();
  const late = tp.estimated && Math.abs(Date.parse(tp.estimated) - Date.parse(tp.scheduled)) >= 60_000;
  if (!late) return <span className={strong ? 'tl-time' : undefined}>{formatClock(tp.scheduled)}</span>;
  const d = Math.round((Date.parse(tp.estimated!) - Date.parse(tp.scheduled)) / 60_000);
  // Early or 3+ min late needs attention; a minute or two late is normal and shown calmly.
  const tone = d < 0 || d >= 3 ? ' alert' : '';
  return (
    <span>
      <span className={`tl-time${tone}`}>{formatClock(tp.estimated!)}</span>{' '}
      <span className="strike caption" aria-label={t.journey.scheduledTime(formatClock(tp.scheduled))}>{formatClock(tp.scheduled)}</span>
      <span className="sr-only"> {d > 0 ? t.journey.delayed(d) : t.journey.early(-d)}</span>
    </span>
  );
}

const dist = (m: number, t: ReturnType<typeof useI18n>['t']) => (m >= 1000 ? t.common.km((m / 1000).toFixed(1)) : t.common.m(Math.round(m / 10) * 10));

/** Where a leg really takes you: a car or taxi leg ends at a road point, so name the stop it leads to. */
export function legTarget(legs: Leg[], i: number, destination: string) {
  const leg = legs[i]!;
  if (leg.mode !== 'TAXI') return leg.to.name;
  const next = legs.slice(i + 1).find(l => l.transit);
  return next ? next.from.name : destination;
}

function WalkItem({ leg, last, target }: { leg: Leg; last: boolean; target: string }) {
  const { t } = useI18n();
  const mins = Math.max(1, Math.round(leg.duration / 60));
  const bike = leg.mode === 'BICYCLE';
  return (
    <li className={`tl-item walk${last ? ' last' : ''}`}>
      <span className="tl-dot small" aria-hidden="true" />
      <div className="tl-row"><TimeShown tp={leg.start} strong /><span>{bike ? t.journey.cycleTo(target) : leg.mode === 'TAXI' ? t.journey.rideTo(target) : t.journey.walkTo(target)}</span></div>
      <p className="tl-sub">{leg.mode === 'TAXI' ? `${t.modes.TAXI} · ` : ''}{t.journey.walkDetails(mins, dist(leg.distance, t))}{leg.rentedBike ? ` · ${t.prefs.bikeCity}` : ''}</p>
      {leg.steps.length > 1 && leg.mode !== 'TAXI' && (
        <details className="disclosure">
          <summary style={{ minHeight: 40, fontSize: 14 }}><span>{t.journey.steps} · {t.journey.stepsCount(leg.steps.length)}</span><Icon.chevronDown size={16} /></summary>
          <ol className="tl-steps">
            {leg.steps.map((s, i) => {
              const f = t.journey.directions[s.direction ?? 'CONTINUE'] ?? t.journey.directions.CONTINUE!;
              return <li key={i}>{f(s.unnamed || !s.street ? t.journey.unnamedPath : s.street)} · {dist(s.distance, t)}</li>;
            })}
          </ol>
        </details>
      )}
    </li>
  );
}

function RideItem({ leg }: { leg: Leg }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const line = leg.route?.shortName ?? leg.route?.longName;
  const where = [leg.from.platform && (leg.mode === 'RAIL' ? t.journey.track(leg.from.platform) : t.journey.platform(leg.from.platform)), leg.from.code && t.journey.stopCode(leg.from.code)].filter(Boolean).join(' · ');
  const cancelled = leg.realtime === 'cancelled';
  const wc = leg.tripWheelchair;
  return (
    <li className="tl-item" style={{ '--rail': modeVar(leg.mode) } as React.CSSProperties}>
      <span className="tl-dot" aria-hidden="true"><ModeIcon mode={leg.mode} size={16} /></span>
      <div className="tl-row"><TimeShown tp={leg.start} strong /><span className="tl-place">{leg.from.name}</span></div>
      {where && <p className="tl-sub">{where}</p>}
      <div className="tl-ride">
        <div className="tl-row" style={{ alignItems: 'center' }}>
          <LineBadge mode={leg.mode} line={line} />
          {leg.headsign && <span className={cancelled ? 'strike' : 'strong'}>{t.journey.towards(leg.headsign)}</span>}
        </div>
        <div className="tl-row caption">
          {cancelled ? <span className="status alert">{t.journey.cancelled}</span> : leg.realtime === 'live' ? <span className="status ok">{t.journey.live}</span> : <span className="status quiet">{t.journey.scheduled}</span>}
          <span>{durationText(leg.duration, t)}</span>
          {leg.agency?.name && <span>{t.journey.operator}: {leg.agency.name}</span>}
        </div>
        <div className="tl-row caption">
          {wc && <span>{wc === 'possible' ? t.journey.wheelchairOk : wc === 'not_possible' ? t.journey.wheelchairNo : t.journey.wheelchairUnknown}</span>}
          {leg.bikesAllowed && leg.bikesAllowed !== 'unknown' && <span>{leg.bikesAllowed === 'allowed' ? t.journey.bikesAllowed : t.journey.bikesNotAllowed}</span>}
        </div>
      </div>
      <Alerts list={leg.alerts} start={leg.start.scheduled} end={leg.end.scheduled} />
      {leg.stops.length > 0 && (
        <>
          <button type="button" className="btn-text" style={{ paddingLeft: 0 }} aria-expanded={open} onClick={() => setOpen(o => !o)}>
            {t.journey.stops(leg.stops.length)} · {open ? t.journey.hideStops : t.journey.showStops}
          </button>
          {open && <ol className="tl-stops">{leg.stops.map((s, i) => <li key={i}><span>{s.name}</span><TimeShown tp={s.time} /></li>)}</ol>}
        </>
      )}
      <div className="tl-row" style={{ marginTop: 8 }}><TimeShown tp={leg.end} strong /><span className="tl-place">{t.journey.getOff(leg.to.name)}</span></div>
      {leg.to.platform && <p className="tl-sub">{leg.mode === 'RAIL' ? t.journey.track(leg.to.platform) : t.journey.platform(leg.to.platform)}</p>}
    </li>
  );
}

export function Timeline({ it, destination }: { it: Itinerary; destination: string }) {
  const { t } = useI18n();
  return (
    <ol className="timeline" aria-label={t.journey.title}>
      {it.legs.map((l, i) => (l.transit ? <RideItem key={i} leg={l} /> : <WalkItem key={i} leg={l} last={false} target={legTarget(it.legs, i, destination)} />))}
      <li className="tl-item last">
        <span className="tl-dot" style={{ background: 'var(--ink)' }} aria-hidden="true"><Icon.map size={14} /></span>
        <div className="tl-row"><TimeShown tp={it.legs[it.legs.length - 1]!.end} strong /><span className="tl-place">{t.journey.arrive}: {destination}</span></div>
      </li>
    </ol>
  );
}

export function Tickets({ it }: { it: Itinerary }) {
  const { t, locale } = useI18n();
  const f = summariseFares(it);
  if (f.status === 'none') return null;
  const ticketFor = (i: number) => f.tickets.find(x => x.legs.includes(i));
  const rides = it.legs.map((l, i) => [l, i] as const).filter(([l]) => l.transit);
  // One row per seller, so a single HSL ticket covering three rides is one row.
  const rows = new Map<string, { seller: string; url?: string; label: string; legs: string[]; zones?: string; price?: string }>();
  for (const [l, i] of rides) {
    const tk = ticketFor(i);
    const adv = ticketAdvice(l, locale, tk);
    if (!adv) continue;
    const key = `${adv.seller}|${tk ? tk.legs.join(',') : `u${i}`}`;
    const lineName = `${t.modes[l.mode]} ${l.route?.shortName ?? ''}`.trim();
    const row = rows.get(key) ?? { seller: adv.seller, url: adv.url, zones: adv.zones, legs: [], price: tk ? formatMoney(tk.amount, tk.currency, locale) : undefined,
      label: adv.source === 'verified' ? (adv.page === 'tickets' ? t.tickets.officialPage : t.tickets.transportPage) : t.tickets.operatorSite };
    row.legs.push(lineName);
    rows.set(key, row);
  }
  return (
    <section className="ticket-card" aria-labelledby="tickets-h">
      <h3 id="tickets-h"><Icon.ticket size={20} />{t.tickets.title}</h3>
      <ul>
        {[...rows.values()].map((r, i) => (
          <li key={i}>
            <div className="route-line"><span className="strong">{r.seller || t.tickets.unknown}</span>{r.price ? <span className="fare">{r.price}</span> : <span className="fare unknown">{t.results.fareUnknown}</span>}</div>
            <p className="caption">{r.legs.length > 1 ? t.tickets.oneTicket(r.legs.join(', ')) : r.legs[0]}{r.zones ? ` · ${t.tickets.zones(r.zones)}` : ''}</p>
            {r.url && /^https?:\/\//.test(r.url) && <ExternalLink href={r.url} className="caption">{r.label}</ExternalLink>}
          </li>
        ))}
      </ul>
      {f.status === 'complete' && <p className="route-line" style={{ marginTop: 8 }}><span>{t.tickets.total}</span><span className="fare">{formatMoney(f.total, f.currency, locale)}</span></p>}
      <p className="caption" style={{ marginTop: 8 }}>{t.tickets.adult} {t.tickets.note}</p>
    </section>
  );
}

export function LeaveHint({ it }: { it: Itinerary }) {
  const { t, locale } = useI18n();
  const now = useNow(15_000);
  const start = bestTime(it.legs[0]!.start);
  const mins = minutesUntil(start, now);
  return (
    <div className="journey-sum">
      <p className="caption">{formatLongDate(start, locale)}</p>
      <p className="display" style={{ fontSize: 34, lineHeight: '38px' }}>{t.journey.leaveAt(formatClock(start))}</p>
      <p className="strong" style={{ marginTop: 4 }}>
        {mins >= 0 && mins < 120 ? `${t.journey.leaveIn(mins)} · ` : ''}{t.journey.arriveAt(formatClock(bestTime(it.legs[it.legs.length - 1]!.end)))} · {durationText(it.duration, t)}
      </p>
      <p style={{ marginTop: 4 }}>{statusLine(it, t)}</p>
    </div>
  );
}

/** Share, calendar, save and print. The share link carries the search, not a snapshot. */
export function JourneyActions({ it, from, to, shareUrl, saveData }: { it: Itinerary; from: string; to: string; shareUrl: string; saveData?: Omit<SavedTrip, 'id' | 'savedAt'> }) {
  const { t } = useI18n();
  const trips = useStored('trips');
  const [toast, setToast] = useState<string | null>(null);
  const saved = trips.some(s => s.itinerary.key === it.key && s.itinerary.start === it.start);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2500); };
  const share = async () => {
    const url = new URL(shareUrl, window.location.origin).toString();
    try {
      if (navigator.share) await navigator.share({ title: `${from} → ${to}`, url });
      else { await navigator.clipboard.writeText(url); flash(t.journey.shared); }
    } catch { /* share sheet closed */ }
  };
  const calendar = () => {
    const ics = toICS([{ uid: `${it.key}@via`, start: it.start, end: it.end, title: `${from} → ${to}`, description: it.legs.filter(l => l.transit).map(l => `${formatClock(l.start.scheduled)} ${t.modes[l.mode]} ${l.route?.shortName ?? ''} ${l.from.name} → ${l.to.name}`).join('\n'), url: new URL(shareUrl, window.location.origin).toString() }]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'via-journey.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <>
      <div className="btn-row" style={{ margin: '16px 0' }}>
        {saveData && <button type="button" className="btn btn-secondary btn-small" disabled={saved} onClick={() => { saveTrip(saveData); flash(t.journey.saved); }}><Icon.saved size={18} />{saved ? t.journey.saved : t.journey.save}</button>}
        <button type="button" className="btn btn-secondary btn-small" onClick={share}><Icon.share size={18} />{t.journey.share}</button>
        <button type="button" className="btn btn-secondary btn-small" onClick={calendar}><Icon.calendar size={18} />{t.journey.calendar}</button>
        <button type="button" className="btn btn-text btn-small" onClick={() => window.print()}>{t.journey.print}</button>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

export function JourneyBody({ it, destination }: { it: Itinerary; destination: string }) {
  const { t } = useI18n();
  const partial = summariseFares(it).status === 'partial' || it.legs.some(l => l.transit && !l.agency?.name);
  return (
    <>
      <Timeline it={it} destination={destination} />
      <Tickets it={it} />
      {partial && <Notice><p>{t.states.partial}</p></Notice>}
      {it.co2Grams != null && it.co2Grams > 0 && <p className="caption">{t.journey.co2(it.co2Grams)}</p>}
    </>
  );
}
