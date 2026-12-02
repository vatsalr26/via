import type { LatLon } from '@/domain/types';
import { AppError } from '@/server/errors';
import { digitransit } from './digitransit';
import type { TransitProvider } from './types';

/** Registered providers, most specific first. Add new countries or operators here. */
const providers: TransitProvider[] = [digitransit];

export function providerFor(...points: LatLon[]): TransitProvider {
  const p = providers.find(x => x.covers(...points));
  if (!p) throw new AppError('OUTSIDE_COVERAGE', 'VIA does not cover this area yet. It plans journeys in Finland and to Estonia.');
  return p;
}

/** Provider for searches without a location (place search, stop by ID). */
export const defaultProvider = digitransit;
export type { TransitProvider, PlanRequest, PlanPreferences } from './types';
