import type { Metadata } from 'next';
import { Suspense } from 'react';
import { dictionary } from '@/i18n';
import { NearbyDepartures } from '@/ui/Departures';
import { pageLocale } from '@/ui/server-locale';

export async function generateMetadata(): Promise<Metadata> { return { title: dictionary(await pageLocale()).departures.title }; }

export default function Page() {
  return <Suspense><NearbyDepartures /></Suspense>;
}
