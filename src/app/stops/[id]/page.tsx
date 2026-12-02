import type { Metadata } from 'next';
import { dictionary } from '@/i18n';
import { StopDepartures } from '@/ui/Departures';
import { pageLocale } from '@/ui/server-locale';

export async function generateMetadata(): Promise<Metadata> { return { title: dictionary(await pageLocale()).departures.stop }; }

export default async function Page({ params }: PageProps<'/stops/[id]'>) {
  const { id } = await params;
  return <StopDepartures id={decodeURIComponent(id)} />;
}
