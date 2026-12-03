'use client';
import Link from 'next/link';
import { useI18n } from '@/ui/i18n';

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <section role="alert">
      <h1 className="title">{t.states.error}</h1>
      <p className="muted" style={{ marginTop: 8 }}>{t.states.errorHint}</p>
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button type="button" className="btn btn-primary btn-small" onClick={reset}>{t.states.retry}</button>
        <Link className="btn btn-secondary btn-small" href="/saved">{t.nav.saved}</Link>
        <Link className="btn btn-text" href="/">{t.nav.plan}</Link>
      </div>
    </section>
  );
}
