'use client';
import Link from 'next/link';
import type { Leg, Mode, RealtimeStatus } from '@/domain/types';
import type { Dict } from '@/i18n/en';
import { ApiFailure } from '@/lib/api';
import { Icon, ModeIcon } from './icons';
import { useI18n } from './i18n';
import { modeVar } from './modes';

export function LineBadge({ mode, line, size = 14 }: { mode: Mode; line?: string; size?: number }) {
  const { t } = useI18n();
  return (
    <span className="badge" style={{ '--badge': modeVar(mode) } as React.CSSProperties}>
      <ModeIcon mode={mode} size={size} />
      {line ? <span>{line}</span> : null}
      <span className="sr-only">{t.modes[mode]}{line ? ` ${line}` : ''}</span>
    </span>
  );
}

/** Ride badges joined by chevrons, with walking minutes between. */
export function LegChain({ legs }: { legs: Leg[] }) {
  const { t } = useI18n();
  const parts = legs.filter(l => l.transit || l.duration >= 60);
  return (
    <span className="chain">
      {parts.map((l, i) => (
        <span key={i} className="chain">
          {i > 0 && <Icon.chevron size={12} className="sep" />}
          {l.transit ? <LineBadge mode={l.mode} line={l.route?.shortName} /> : (
            <span className="walk-chip" title={t.modes[l.mode]}><ModeIcon mode={l.mode} size={16} /><span>{Math.round(l.duration / 60)}</span><span className="sr-only">{t.time.min} {t.modes[l.mode]}</span></span>
          )}
        </span>
      ))}
    </span>
  );
}

export function Status({ status, label }: { status: RealtimeStatus | 'delayed'; label: string }) {
  const cls = status === 'cancelled' || status === 'delayed' ? 'alert' : status === 'live' ? 'ok' : 'quiet';
  return <span className={`status ${cls}`}>{label}</span>;
}

export function Notice({ tone = 'info', title, children, actions }: { tone?: 'info' | 'alert'; title?: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className={`notice${tone === 'alert' ? ' alert' : ''}`} role={tone === 'alert' ? 'alert' : 'status'}>
      {tone === 'alert' ? <Icon.alert /> : <Icon.info />}
      <div className="notice-body">
        {title && <p className="strong">{title}</p>}
        {children}
        {actions && <div className="btn-row">{actions}</div>}
      </div>
    </div>
  );
}

/** Plain-language message and next step for an API failure. */
/** "Wheelchair accessible, Fewer changes": the options the planner had to set aside. */
export function relaxedNames(keys: import('@/domain/types').RelaxableOption[], t: Dict): string {
  return keys.map(k => t.prefs[k]).join(', ');
}

export function errorMessage(e: unknown, t: Dict): string {
  const code = e instanceof ApiFailure ? e.code : 'NETWORK';
  switch (code) {
    case 'OFFLINE': return t.states.offline;
    case 'RATE_LIMITED': return t.states.rateLimited;
    case 'NO_KEY': return t.states.noKey;
    case 'UPSTREAM_TIMEOUT': return t.states.timeout;
    case 'OUTSIDE_COVERAGE': return t.states.outsideCoverage;
    case 'STALE_PAGE': return t.states.stalePage;
    case 'UPSTREAM_ERROR': case 'UPSTREAM_REJECTED_KEY': case 'UPSTREAM_RATE_LIMITED': case 'INVALID_UPSTREAM_DATA': return t.states.upstream;
    default: return t.states.error;
  }
}

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n();
  const offline = error instanceof ApiFailure && error.code === 'OFFLINE';
  return (
    <Notice tone="alert" actions={<>
      {onRetry && <button className="btn btn-secondary btn-small" onClick={onRetry}>{t.states.retry}</button>}
      {offline ? <Link className="btn btn-text" href="/saved">{t.states.offlineAction}</Link>
        : <a className="btn btn-text" href="https://opas.matka.fi/" target="_blank" rel="noopener noreferrer">{t.states.officialPlanner}<Icon.external size={16} /><span className="sr-only">({t.common.external})</span></a>}
    </>}>
      <p>{errorMessage(error, t)}</p>
    </Notice>
  );
}

export function ExternalLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  const { t } = useI18n();
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}<Icon.external size={14} /><span className="sr-only"> ({t.common.external})</span>
    </a>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  const { t } = useI18n();
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">{t.states.loading}</span>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton skel-route" />)}
    </div>
  );
}
