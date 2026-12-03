'use client';
import { alertApplies } from '@/domain/alerts';
import { formatMoney, summariseFares } from '@/domain/fares';
import type { Label, Reason } from '@/domain/ranking';
import { tripStatus } from '@/domain/realtime';
import { differentDay, formatClock, splitDuration } from '@/domain/time';
import type { Itinerary, Locale } from '@/domain/types';
import type { Dict } from '@/i18n/en';
import { LegChain, Status } from './common';
import { useI18n } from './i18n';

export function reasonText(r: Reason, t: Dict, locale: Locale): string {
  const R = t.results.reasons;
  switch (r.key) {
    case 'arrives-first': return R['arrives-first'](formatClock(r.time));
    case 'leaves-last': return R['leaves-last'](formatClock(r.time));
    case 'shortest-trip': return R['shortest-trip'](r.minutes);
    case 'changes': return R.changes(r.count);
    case 'lowest-fare': return R['lowest-fare'](formatMoney(r.amount, r.currency, locale));
    case 'balance': return R.balance(r.laterMin, r.fewerChanges, r.lessWalkMin);
    case 'only-option': return R['only-option'];
  }
}

export function durationText(sec: number, t: Dict) { const { h, m } = splitDuration(sec); return t.results.duration(h, m); }

export function statusLine(it: Itinerary, t: Dict) {
  const s = tripStatus(it);
  switch (s.kind) {
    case 'cancelled': return <Status status="cancelled" label={t.results.status.cancelled} />;
    case 'delayed': return <Status status="delayed" label={t.results.status.delayed(t.modes[s.mode], s.minutes)} />;
    case 'on-time': return <Status status="live" label={`${t.journey.live} · ${t.results.status.onTime}`} />;
    case 'scheduled': return <Status status="scheduled" label={t.results.status.scheduled} />;
    case 'no-rides': return null;
  }
}

export function FareText({ it }: { it: Itinerary }) {
  const { t, locale } = useI18n();
  const f = summariseFares(it);
  if (f.status === 'none') return null;
  if (f.status === 'complete') return <span className="fare">{formatMoney(f.total, f.currency, locale)}</span>;
  return <span className="fare unknown">{t.results.fareUnknown}</span>;
}

export function RouteRow({ it, labels, onOpen, current }: { it: Itinerary; labels: Label[]; onOpen: () => void; current?: boolean }) {
  const { t, locale } = useI18n();
  const rides = it.legs.filter(l => l.transit);
  const walkMin = Math.round(it.walkTime / 60);
  const first = rides[0];
  const nextDay = differentDay(it.start, it.end);
  const top = labels[0];
  const cancelled = it.legs.some(l => l.realtime === 'cancelled');
  // Only alerts in effect during this journey count; a stop moving next week is not a disruption today.
  const disrupted = it.legs.some(l => l.transit && l.alerts.some(a => (a.severity === 'severe' || a.severity === 'warning') && alertApplies(a, l.start.scheduled, l.end.scheduled)));
  return (
    <button type="button" className="route" onClick={onOpen} aria-current={current ? 'true' : undefined}>
      {top && (
        <div className="route-line">
          <span className="tag">{t.results.labels[top.kind]}{labels.length > 1 ? ` · ${labels.slice(1).map(l => t.results.labels[l.kind]).join(' · ')}` : ''}</span>
        </div>
      )}
      <div className="route-line">
        <span className={`times${cancelled ? ' strike' : ''}`}>
          {formatClock(it.start)}–{formatClock(it.end)}{nextDay && <sup className="caption"> +1</sup>}
        </span>
        <span className="strong">{durationText(it.duration, t)}</span>
      </div>
      <div className="route-line">
        <LegChain legs={it.legs} />
        <FareText it={it} />
      </div>
      <div className="route-line">
        <span className="why">
          {top ? reasonText(top.reason, t, locale) : rides.length ? t.results.changes(it.transfers) : it.legs[0]?.mode === 'BICYCLE' ? t.results.bikeOnly : t.results.walkOnly}
          {rides.length > 0 && <> · {t.results.walk(walkMin)}</>}
          {first && <> · {first.from.name}</>}
        </span>
      </div>
      <div className="route-line">
        {statusLine(it, t)}
        {disrupted && <span className="status alert">{t.results.disruption}</span>}
      </div>
      {nextDay && <span className="sr-only">{t.results.nextDay}</span>}
    </button>
  );
}
