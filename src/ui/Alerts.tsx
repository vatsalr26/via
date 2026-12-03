'use client';
import { splitAlerts } from '@/domain/alerts';
import type { ServiceAlert } from '@/domain/types';
import { ExternalLink } from './common';
import { Icon } from './icons';
import { useI18n } from './i18n';

function AlertItem({ a }: { a: ServiceAlert }) {
  const { t } = useI18n();
  const more = a.description && a.description !== a.header;
  return (
    <div className="alert-item">
      <p className="strong">{a.header}</p>
      {more && (
        <details className="alert-more">
          <summary>{t.journey.details}</summary>
          <p className="caption" style={{ color: 'var(--ink)' }}>{a.description}</p>
        </details>
      )}
      {a.url && /^https:\/\//.test(a.url) && <ExternalLink href={a.url} className="caption">{t.journey.moreInfo}</ExternalLink>}
    </div>
  );
}

/** Alerts for one ride: what is in effect now first (short), notices for other days folded away. */
export function Alerts({ list, start, end, title }: { list: ServiceAlert[]; start: string; end: string; title?: string }) {
  const { t } = useI18n();
  if (!list.length) return null;
  const { now, later } = splitAlerts(list, start, end);
  const serious = now.some(a => a.severity === 'severe' || a.severity === 'warning');
  return (
    <>
      {now.length > 0 && (
        <div className={`notice${serious ? ' alert' : ''}`} role="note" style={{ margin: '8px 0' }}>
          {serious ? <Icon.alert /> : <Icon.info />}
          <div className="notice-body">{title && <p className="alert-title">{title}</p>}{now.map(a => <AlertItem key={a.id} a={a} />)}</div>
        </div>
      )}
      {later.length > 0 && (
        <details className="alert-later">
          <summary><Icon.info size={16} />{t.journey.otherNotices(later.length)}</summary>
          {later.map(a => <AlertItem key={a.id} a={a} />)}
        </details>
      )}
    </>
  );
}

