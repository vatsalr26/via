import type { Metadata } from 'next';
import { VERIFIED_ON } from '@/domain/data/ticket-authorities';
import { dictionary } from '@/i18n';
import { SOURCES } from '@/i18n/pages';
import { pageLocale } from '@/ui/server-locale';

export async function generateMetadata(): Promise<Metadata> { return { title: dictionary(await pageLocale()).about.title }; }

export default async function Page() {
  const l = await pageLocale();
  const t = dictionary(l);
  return (
    <article aria-labelledby="about-h">
      <h1 id="about-h" className="display" style={{ fontSize: 34, lineHeight: '38px', marginBottom: 12 }}>{t.about.title}</h1>
      <p>{t.about.body}</p>
      <h2 className="section">{t.about.sources}</h2>
      <ul className="rows">
        {SOURCES.map(s => (
          <li key={s.name} style={{ padding: '10px 0' }}>
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="strong">{s.name}</a>
            <span className="caption" style={{ display: 'block' }}>{s.use[l]} · {s.licence}</span>
          </li>
        ))}
      </ul>
      <h2 className="section">{t.about.accuracy}</h2>
      <p>{t.about.accuracyBody}</p>
      <h2 className="section">{t.tickets.title}</h2>
      <p>{t.tickets.note}</p>
      <p className="caption" style={{ marginTop: 8 }}>{t.about.linksChecked(VERIFIED_ON)}</p>
    </article>
  );
}
