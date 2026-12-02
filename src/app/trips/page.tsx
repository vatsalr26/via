import type { Metadata } from 'next';
import { Suspense } from 'react';
import { dictionary } from '@/i18n';
import { pageLocale } from '@/ui/server-locale';
import { Trips } from '@/ui/Trips';

export async function generateMetadata(): Promise<Metadata> { return { title: dictionary(await pageLocale()).trips.title }; }

export default function Page() {
  return <Suspense><Trips /></Suspense>;
}
