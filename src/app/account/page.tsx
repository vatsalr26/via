import type { Metadata } from 'next';
import { dictionary } from '@/i18n';
import { Account } from '@/ui/Account';
import { pageLocale } from '@/ui/server-locale';

export async function generateMetadata(): Promise<Metadata> { return { title: dictionary(await pageLocale()).account.title, robots: { index: false } }; }

export default function Page() {
  return <Account />;
}
