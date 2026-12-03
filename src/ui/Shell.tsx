'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LOCALE_COOKIE, LOCALES } from '@/i18n';
import type { Locale } from '@/domain/types';
import { Icon } from './icons';
import { useI18n } from './i18n';
import { useDesktop } from './hooks';
import { setSnap, useScene, useSnap, type Snap } from './map/store';
import { setTheme, THEMES, useTheme } from './theme';

const MapView = dynamic(() => import('./map/MapView'), { ssr: false, loading: () => null });

const SNAP_PX = (s: Snap, vh: number) => (s === 'peek' ? 148 : s === 'half' ? Math.round(vh * 0.58) : Math.round(vh * 0.92));

/**
 * Loads the map only when it is wanted. MapLibre is the biggest script by far and costs
 * seconds of main-thread time on a slow phone, so on phones it waits for the person to touch,
 * scroll or press a key (or tap "Show map"); the list they came for is never held up.
 * Desktops load it after the page is idle, or at once when there is something to draw.
 */
function useMapWanted() {
  const scene = useScene();
  const desktop = useDesktop();
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched) return;
    // Mount the map after the interaction has painted, so the tap itself stays fast (INP).
    let handle: number | undefined;
    const on = () => {
      if (handle !== undefined) return;
      handle = typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(() => setTouched(true), { timeout: 1000 })
        : (setTimeout(() => setTouched(true), 200) as unknown as number);
    };
    const opts = { once: true, passive: true } as const;
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach(e => window.addEventListener(e, on, opts));
    const idle = desktop ? setTimeout(on, 2500) : undefined;
    return () => {
      events.forEach(e => window.removeEventListener(e, on));
      clearTimeout(idle);
      if (handle !== undefined) { if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(handle); clearTimeout(handle); }
    };
  }, [touched, desktop]);
  const hasContent = scene.lines.length > 0 || scene.stops.length > 0 || !!scene.you;
  return { wanted: touched || (desktop && hasContent), hasContent, show: () => setTouched(true) };
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const desktop = useDesktop();
  const snap = useSnap();
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; h: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const mapState = useMapWanted();

  useEffect(() => {
    if (desktop || !panel.current) return;
    panel.current.style.setProperty('--sheet-h', `${SNAP_PX(snap, window.innerHeight)}px`);
  }, [snap, desktop]);

  const onDown = (e: React.PointerEvent) => {
    if (!panel.current) return;
    drag.current = { y: e.clientY, h: panel.current.getBoundingClientRect().height };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !panel.current) return;
    const h = Math.min(window.innerHeight * 0.95, Math.max(120, drag.current.h + drag.current.y - e.clientY));
    panel.current.style.setProperty('--sheet-h', `${h}px`);
  };
  const onUp = (e: React.PointerEvent) => {
    if (!drag.current || !panel.current) return;
    const moved = Math.abs(e.clientY - drag.current.y);
    drag.current = null;
    setDragging(false);
    const vh = window.innerHeight;
    if (moved < 6) { cycle(); return; }
    const h = panel.current.getBoundingClientRect().height;
    const best = (['peek', 'half', 'full'] as Snap[]).sort((a, b) => Math.abs(SNAP_PX(a, vh) - h) - Math.abs(SNAP_PX(b, vh) - h))[0]!;
    panel.current.style.setProperty('--sheet-h', `${SNAP_PX(best, vh)}px`);
    setSnap(best);
  };
  const cycle = () => setSnap(snap === 'half' ? 'full' : snap === 'full' ? 'peek' : 'half');

  return (
    <div className="app">
      <a href="#main" className="skip">{t.app.skip}</a>
      <div className="map-area" aria-hidden={!desktop && snap === 'full' ? true : undefined}>
        {mapState.wanted ? <MapView /> : (
          <div className="map-placeholder">
            <button type="button" className="map-show btn btn-secondary btn-small" onClick={mapState.show}><Icon.map size={18} />{t.map.show}</button>
          </div>
        )}
      </div>
      <div ref={panel} className={`panel${dragging ? ' dragging' : ''}`} data-snap={snap}>
        <button
          type="button" className="sheet-handle" aria-label={snap === 'peek' ? t.map.collapse : t.map.expand}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cycle(); } }}
        />
        <div className="panel-scroll">
          <TopBar />
          <main id="main" tabIndex={-1}>{children}</main>
          <Footer />
        </div>
      </div>
    </div>
  );
}

function TopBar() {
  const { t, locale } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const items = [
    { href: '/' as const, label: t.nav.plan, icon: Icon.route },
    { href: '/departures' as const, label: t.nav.departures, icon: Icon.departures },
    { href: '/trips' as const, label: t.nav.trips, icon: Icon.map },
    { href: '/saved' as const, label: t.nav.saved, icon: Icon.saved },
  ];
  const setLang = (l: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  return (
    <>
      <header className="topbar">
        <Link href="/" className="logo" aria-label={`${t.app.name}, ${t.nav.plan}`}>VIA</Link>
        <div className="top-tools">
          <label className="sr-only" htmlFor="lang">{t.lang.label}</label>
          <select id="lang" className="lang" value={locale} onChange={e => setLang(e.target.value as Locale)}>
            {LOCALES.map(l => <option key={l} value={l} lang={l}>{l.toUpperCase()}</option>)}
          </select>
          <ThemeButton />
        </div>
      </header>
      <nav className="tabnav" aria-label={t.nav.menu}>
        {items.map(({ href, label, icon }) => {
          const current = href === '/' ? path === '/' : path.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={current ? 'page' : undefined}>
              {icon({ size: 20 })}<span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

function ThemeButton() {
  const { t } = useI18n();
  const { choice } = useTheme();
  const next = THEMES[(THEMES.indexOf(choice) + 1) % THEMES.length]!;
  const change = () => {
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) { root.classList.add('theme-anim'); setTimeout(() => root.classList.remove('theme-anim'), 400); }
    setTheme(next);
  };
  const icon = choice === 'light' ? Icon.sun : choice === 'dark' ? Icon.moon : Icon.contrast;
  return (
    <button type="button" className="theme-btn" onClick={change} aria-label={t.theme.now(t.theme[choice])} title={t.theme.now(t.theme[choice])}>
      <span key={choice} style={{ display: 'grid' }}>{icon({ size: 20 })}</span>
    </button>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="foot">
      <p>{t.footer.noTickets} {t.footer.data}</p>
      <nav aria-label={t.nav.about}>
        <Link href="/about">{t.nav.about}</Link>
        <Link href="/privacy">{t.nav.privacy}</Link>
      </nav>
    </footer>
  );
}
