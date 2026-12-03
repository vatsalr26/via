import type { Mode } from '@/domain/types';

// Simple 24px line icons. Decorative unless given a title.
type P = { size?: number; title?: string; className?: string };
const svg = (paths: React.ReactNode, { size = 20, title, className }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    className={className} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} focusable="false">
    {title && <title>{title}</title>}
    {paths}
  </svg>
);

export const Icon = {
  bus: (p: P = {}) => svg(<><rect x="5" y="3" width="14" height="15" rx="3" /><path d="M5 11h14M8 21v-3M16 21v-3" /><circle cx="8.5" cy="14.5" r=".5" fill="currentColor" /><circle cx="15.5" cy="14.5" r=".5" fill="currentColor" /></>, p),
  tram: (p: P = {}) => svg(<><rect x="6" y="6" width="12" height="12" rx="3" /><path d="M9 2h6M12 2v4M6 12h12M8 21l1.5-3M16 21l-1.5-3" /></>, p),
  metro: (p: P = {}) => svg(<><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M7.5 16.5v-9l4.5 6 4.5-6v9" /></>, p),
  train: (p: P = {}) => svg(<><rect x="6" y="3" width="12" height="14" rx="4" /><path d="M6 11h12M9 21l1.5-4M15 21l-1.5-4" /><circle cx="9.5" cy="14" r=".5" fill="currentColor" /><circle cx="14.5" cy="14" r=".5" fill="currentColor" /></>, p),
  ferry: (p: P = {}) => svg(<><path d="M3 17c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M5 14l1-5h12l1 5M9 9V5h6v4" /></>, p),
  plane: (p: P = {}) => svg(<path d="M10.5 3.5a1.5 1.5 0 0 1 3 0V9l7 4v2l-7-2v4.5l2 1.5v1.5L12 19l-3.5 1.5V19l2-1.5V13l-7 2v-2l7-4z" />, p),
  walk: (p: P = {}) => svg(<><circle cx="13" cy="4" r="1.6" /><path d="M10 21l2-6 3 3v3M8 10l3-3 3 2 2 3M11 7l-1 5" /></>, p),
  bike: (p: P = {}) => svg(<><circle cx="6" cy="16" r="3.5" /><circle cx="18" cy="16" r="3.5" /><path d="M6 16l4-7h5l3 7M10 9l3 7h-1M14 6h2" /></>, p),
  coach: (p: P = {}) => svg(<><rect x="3" y="5" width="18" height="11" rx="3" /><path d="M3 11h18M7 19v-3M17 19v-3" /></>, p),
  taxi: (p: P = {}) => svg(<><path d="M5 12l2-5h10l2 5v5H5zM5 17v2M19 17v2M10 7V5h4v2" /></>, p),
  search: (p: P = {}) => svg(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>, p),
  swap: (p: P = {}) => svg(<path d="M7 4v16M7 4L4 7M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3" />, p),
  locate: (p: P = {}) => svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>, p),
  star: (p: P & { filled?: boolean } = {}) => svg(<path d="M12 3l2.8 5.9 6.2.8-4.6 4.3 1.2 6.2L12 17.2 6.4 20.2l1.2-6.2L3 9.7l6.2-.8z" fill={p.filled ? 'currentColor' : 'none'} />, p),
  sun: (p: P = {}) => svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>, p),
  moon: (p: P = {}) => svg(<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />, p),
  contrast: (p: P = {}) => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor" /></>, p),
  chevron: (p: P = {}) => svg(<path d="M9 6l6 6-6 6" />, p),
  chevronDown: (p: P = {}) => svg(<path d="M6 9l6 6 6-6" />, p),
  back: (p: P = {}) => svg(<path d="M15 6l-6 6 6 6" />, p),
  close: (p: P = {}) => svg(<path d="M6 6l12 12M18 6L6 18" />, p),
  clock: (p: P = {}) => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, p),
  share: (p: P = {}) => svg(<><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="M8.2 10.8l7.6-4.6M8.2 13.2l7.6 4.6" /></>, p),
  calendar: (p: P = {}) => svg(<><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>, p),
  alert: (p: P = {}) => svg(<><path d="M12 3l10 18H2z" /><path d="M12 10v4M12 17.5v.5" /></>, p),
  info: (p: P = {}) => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>, p),
  wheelchair: (p: P = {}) => svg(<><circle cx="11" cy="4" r="1.6" /><path d="M11 7v6h5l2 5M11 10h4M8.5 11a5 5 0 1 0 6 7" /></>, p),
  ticket: (p: P = {}) => svg(<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v10" strokeDasharray="0" />, p),
  external: (p: P = {}) => svg(<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />, p),
  map: (p: P = {}) => svg(<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14" />, p),
  list: (p: P = {}) => svg(<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />, p),
  saved: (p: P = {}) => svg(<path d="M6 3h12v18l-6-4-6 4z" />, p),
  route: (p: P = {}) => svg(<><circle cx="6" cy="19" r="2.5" /><circle cx="18" cy="5" r="2.5" /><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5" /></>, p),
  departures: (p: P = {}) => svg(<><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M7 9h6M7 13h10M7 17h4" /></>, p),
  globe: (p: P = {}) => svg(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>, p),
  dots: (p: P = {}) => svg(<><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>, p),
  up: (p: P = {}) => svg(<path d="M6 15l6-6 6 6" />, p),
  down: (p: P = {}) => svg(<path d="M6 9l6 6 6-6" />, p),
  plus: (p: P = {}) => svg(<path d="M12 5v14M5 12h14" />, p),
  live: (p: P = {}) => svg(<><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4" /></>, p),
};

export function ModeIcon({ mode, size = 16, title }: { mode: Mode; size?: number; title?: string }) {
  const p = { size, title };
  switch (mode) {
    case 'BUS': return Icon.bus(p);
    case 'COACH': return Icon.coach(p);
    case 'TRAM': return Icon.tram(p);
    case 'SUBWAY': return Icon.metro(p);
    case 'RAIL': return Icon.train(p);
    case 'FERRY': return Icon.ferry(p);
    case 'AIRPLANE': return Icon.plane(p);
    case 'BICYCLE': return Icon.bike(p);
    case 'TAXI': return Icon.taxi(p);
    default: return Icon.walk(p);
  }
}
