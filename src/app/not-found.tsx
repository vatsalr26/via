import Link from 'next/link';
import { dictionary } from '@/i18n';
import { pageLocale } from '@/ui/server-locale';

export default async function NotFound() {
  const t = dictionary(await pageLocale());
  return (
    <section>
      <h1 className="display" style={{ fontSize: 34, lineHeight: '38px' }}>{t.states.notFound}</h1>
      <p style={{ margin: '12px 0' }}>{t.states.notFoundHint}</p>
      <div className="btn-row">
        <Link href="/" className="btn btn-primary btn-small">{t.nav.plan}</Link>
        <Link href="/departures" className="btn btn-secondary btn-small">{t.nav.departures}</Link>
      </div>
    </section>
  );
}
