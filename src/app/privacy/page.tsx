import type { Metadata } from 'next';
import { PRIVACY } from '@/i18n/pages';
import { pageLocale } from '@/ui/server-locale';

export async function generateMetadata(): Promise<Metadata> { return { title: PRIVACY[await pageLocale()].title }; }

export default async function Page() {
  const p = PRIVACY[await pageLocale()];
  return (
    <article className="prose" aria-labelledby="privacy-h">
      <h1 id="privacy-h" className="display" style={{ fontSize: 34, lineHeight: '38px', marginBottom: 12 }}>{p.title}</h1>
      <p>{p.intro}</p>
      {p.sections.map(s => (
        <section key={s.h}>
          <h2 className="section">{s.h}</h2>
          {s.list && <ul style={{ listStyle: 'disc', paddingLeft: 20 }}>{s.list.map(x => <li key={x} style={{ margin: '4px 0' }}>{x}</li>)}</ul>}
          {s.p?.map(x => <p key={x} style={{ marginTop: 8 }}>{x}</p>)}
        </section>
      ))}
    </article>
  );
}
