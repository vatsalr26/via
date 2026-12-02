import { TICKET_AUTHORITIES, type TicketAuthority } from './data/ticket-authorities';
import type { Itinerary, Leg, Locale } from './types';

export interface Ticket {
  /** Product name from the fare data, e.g. "regular". */
  name: string;
  /** Zones, when the product ID carries them (HSL "HSL:ABC" -> "ABC"). */
  zones?: string;
  amount: number;
  currency: string;
  /** Indexes into the itinerary's legs that this ticket covers. */
  legs: number[];
  feed?: string;
}

export type FareSummary =
  | { status: 'none' } // no rides: walking or cycling only
  | { status: 'complete'; total: number; currency: string; tickets: Ticket[] }
  | { status: 'partial'; tickets: Ticket[]; unknownLegs: number[] };

/** "HSL:ABC" -> "ABC". Only for products that look like zone codes. */
export function zonesOf(productId: string): string | undefined {
  const code = productId.split(':')[1];
  return code && /^[A-E]{1,5}$/.test(code) ? code : undefined;
}

/**
 * Builds a fare summary from the per-leg fare products in the routing data.
 * A price counts only when it is certain: every ride has exactly one standard (adult)
 * product with a price. Several different prices for one ride, a missing price, or mixed
 * currencies make the result partial, and the UI says "Check with operator".
 */
export function summariseFares(it: Itinerary): FareSummary {
  const rides = it.legs.map((l, i) => [l, i] as const).filter(([l]) => l.transit);
  if (!rides.length) return { status: 'none' };
  const byUse = new Map<string, Ticket>();
  const unknownLegs: number[] = [];
  for (const [leg, i] of rides) {
    const priced = leg.fares.filter(f => f.defaultRider && f.amount != null && f.currency);
    const distinct = new Map(priced.map(f => [`${f.productId}|${f.amount}|${f.currency}`, f]));
    if (distinct.size !== 1) { unknownLegs.push(i); continue; }
    const f = [...distinct.values()][0]!;
    const t = byUse.get(f.useId);
    if (t) t.legs.push(i);
    else byUse.set(f.useId, { name: f.name, zones: zonesOf(f.productId), amount: f.amount!, currency: f.currency!, legs: [i], feed: leg.feed });
  }
  const tickets = [...byUse.values()];
  const currencies = new Set(tickets.map(t => t.currency));
  if (unknownLegs.length || currencies.size > 1) return { status: 'partial', tickets, unknownLegs };
  return { status: 'complete', total: round2(tickets.reduce((s, t) => s + t.amount, 0)), currency: tickets[0]!.currency, tickets };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function formatMoney(amount: number, currency: string, locale: Locale) {
  return new Intl.NumberFormat(locale === 'fi' ? 'fi-FI' : locale === 'sv' ? 'sv-FI' : 'en-IE', { style: 'currency', currency }).format(amount);
}

export interface TicketAdvice {
  /** Who sells the ticket. */
  seller: string;
  url?: string;
  /** verified: from VIA's checked list. feed: operator website from the timetable data (not checked by VIA). */
  source: 'verified' | 'feed';
  page?: TicketAuthority['page'];
  zones?: string;
}

/** Which ticket a ride needs and where to check it. Never a "buy" link from VIA. */
export function ticketAdvice(leg: Leg, locale: Locale, ticket?: Ticket): TicketAdvice | null {
  if (!leg.transit) return null;
  const auth = leg.feed ? TICKET_AUTHORITIES[leg.feed] : undefined;
  if (auth) return { seller: auth.name, url: auth.url[locale] ?? auth.url.en, source: 'verified', page: auth.page, zones: ticket?.zones };
  const url = leg.agency?.fareUrl || leg.agency?.url;
  return { seller: leg.agency?.name ?? leg.feed ?? '', url: url || undefined, source: 'feed', zones: ticket?.zones };
}
