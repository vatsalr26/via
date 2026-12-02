import Link from 'next/link';
import { dictionary } from '@/i18n';
import { pageLocale } from '@/ui/server-locale';

export default async function NotFound() {
  const t = dictionary(await pageLocale());
  return (
    <section>
      <h1 className="display" style={{ fontSize: 34, lineHeight: '38px' }}>{t.states.notFound}</h1>
      <p style={{ margin: '12px 0' }}>{t.states.notFoundHint}</p>
      <Link href="/" className="btn btn-primary">{t.nav.plan}</Link>
    </section>
  );
}
