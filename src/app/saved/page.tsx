import type { Metadata } from 'next';
import { Suspense } from 'react';
import { dictionary } from '@/i18n';
import { Saved } from '@/ui/Saved';
import { pageLocale } from '@/ui/server-locale';

export async function generateMetadata(): Promise<Metadata> { return { title: dictionary(await pageLocale()).saved.title }; }

export default function Page() {
  return <Suspense><Saved /></Suspense>;
}
