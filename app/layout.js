import '@fontsource/bodoni-moda/500.css';
import '@fontsource/hanken-grotesk/500.css';
import '@fontsource/hanken-grotesk/600.css';
import '@fontsource/hanken-grotesk/700.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './globals.css';
export const metadata = { title: 'VIA — journeys across Finland' };
export const viewport = { width: 'device-width', initialScale: 1 };
export default function Layout({ children }) { return <html lang="en"><body>{children}</body></html>; }
