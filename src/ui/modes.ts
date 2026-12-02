import type { Mode } from '@/domain/types';

/**
 * Mode colours. V4 defines bus, train and ferry; the others extend it with the same depth
 * and at least 4.5:1 contrast against white text (checked in tests/unit/contrast.test.ts).
 */
export const MODE_COLOR: Record<Mode, string> = {
  BUS: '#0B7A4F',
  COACH: '#0B7A4F',
  RAIL: '#7A3FB0',
  FERRY: '#007FA8',
  TRAM: '#00766C',
  SUBWAY: '#C2410C',
  AIRPLANE: '#0A1640',
  BICYCLE: '#4D7C0F',
  TAXI: '#5B6480',
  WALK: '#5B6480',
  OTHER: '#5B6480',
};

export const modeVar = (m: Mode) => `var(--mode-${m.toLowerCase()})`;
