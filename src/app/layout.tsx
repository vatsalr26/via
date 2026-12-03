import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { dictionary } from '@/i18n';
import { I18nProvider } from '@/ui/i18n';
import { pageLocale, pageTheme } from '@/ui/server-locale';
import { Shell } from '@/ui/Shell';
import { SwRegister } from '@/ui/SwRegister';
import './globals.css';

// Self-hosted fonts (SIL OFL): no request to a font CDN.
const display = localFont({ src: '../fonts/bodoni-moda-latin-500-normal.woff2', weight: '500', variable: '--font-display', display: 'swap', fallback: ['Georgia', 'serif'] });
const text = localFont({
  src: [
    { path: '../fonts/hanken-grotesk-latin-500-normal.woff2', weight: '500' },
    { path: '../fonts/hanken-grotesk-latin-600-normal.woff2', weight: '600' },
    { path: '../fonts/hanken-grotesk-latin-700-normal.woff2', weight: '700' },
  ],
  variable: '--font-text', display: 'swap', fallback: ['system-ui', 'sans-serif'],
});

const locale = pageLocale;

export async function generateMetadata(): Promise<Metadata> {
  const t = dictionary(await locale());
  return {
    title: { default: `${t.app.name} · ${t.app.tagline}`, template: `%s · ${t.app.name}` },
    description: t.app.description,
    applicationName: t.app.name,
    appleWebApp: { capable: true, title: t.app.name, statusBarStyle: 'default' },
    formatDetection: { telephone: false },
    icons: { icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: '/icons/apple-180.png' },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#FFFFFF' }, { media: '(prefers-color-scheme: dark)', color: '#0B1020' }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const l = await locale();
  const theme = await pageTheme();
  return (
    <html lang={l} data-theme={theme} className={`${display.variable} ${text.variable}`}>
      <body>
        <I18nProvider locale={l}>
          <Shell>{children}</Shell>
        </I18nProvider>
        <SwRegister />
      </body>
    </html>
  );
}
