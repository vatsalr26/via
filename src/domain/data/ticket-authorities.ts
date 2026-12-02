import type { Locale } from '../types';

export interface TicketAuthority {
  name: string;
  /** Official page about tickets (or public transport, when the city has no ticket page). */
  url: Partial<Record<Locale, string>> & { en: string };
  /** What the link is: a ticket and price page, or a general public-transport page. */
  page: 'tickets' | 'transport';
  /** HSL-style fare zones apply. */
  zones?: boolean;
}

/**
 * Who sells tickets for each Digitransit feed. In regional systems the bus company in the
 * data is a subcontractor; the ticket comes from the regional authority listed here.
 *
 * Every URL was opened on 2026-12-03, either by `npm run verify:links` (HTTP 200 and a
 * matching page title) or, for sites that block scripts (hsl.fi), in a real browser by
 * following the link from the operator's own home page. Re-run before release.
 */
export const VERIFIED_ON = '2026-12-03';

export const TICKET_AUTHORITIES: Record<string, TicketAuthority> = {
  HSL: { name: 'HSL', page: 'tickets', zones: true, url: { en: 'https://www.hsl.fi/en/tickets-and-fares', fi: 'https://www.hsl.fi/liput-ja-hinnat', sv: 'https://www.hsl.fi/sv/biljetter-och-priser' } },
  HSLlautta: { name: 'HSL', page: 'tickets', zones: true, url: { en: 'https://www.hsl.fi/en/tickets-and-fares', fi: 'https://www.hsl.fi/liput-ja-hinnat', sv: 'https://www.hsl.fi/sv/biljetter-och-priser' } },
  FOLI: { name: 'Föli', page: 'tickets', url: { en: 'https://www.foli.fi/en/tickets', fi: 'https://www.foli.fi/fi/liput', sv: 'https://www.foli.fi/sv/biljetter' } },
  tampere: { name: 'Nysse', page: 'tickets', url: { en: 'https://www.nysse.fi/en/tickets-and-fares.html', fi: 'https://www.nysse.fi/liput-ja-hinnat.html' } },
  digitraffic: { name: 'VR', page: 'tickets', url: { en: 'https://www.vr.fi/en/train-tickets', fi: 'https://www.vr.fi/junaliput', sv: 'https://www.vr.fi/sv/tagbiljetter' } },
  VR_bussit: { name: 'VR', page: 'tickets', url: { en: 'https://www.vr.fi/en/train-tickets', fi: 'https://www.vr.fi/junaliput', sv: 'https://www.vr.fi/sv/tagbiljetter' } },
  OULU: { name: 'Oulun seudun liikenne (OSL)', page: 'tickets', url: { en: 'https://www.osl.fi/en/tickets-and-fares/', fi: 'https://www.osl.fi/liput-ja-hinnat/' } },
  Kuopio: { name: 'Vilkku', page: 'tickets', url: { en: 'https://vilkku.kuopio.fi/en/tickets-and-prices' } },
  LINKKI: { name: 'Linkki', page: 'tickets', url: { en: 'https://linkki.jyvaskyla.fi/en/liput-ja-hinnat' } },
  Joensuu: { name: 'JOJO', page: 'tickets', url: { en: 'https://jojo.joensuu.fi/en/tickets/' } },
  Lahti: { name: 'LSL', page: 'tickets', url: { en: 'https://www.lsl.fi/liput-ja-hinnat/' } },
  Rovaniemi: { name: 'Linkkari', page: 'tickets', url: { en: 'https://www.linkkari.fi/Liput-ja-hinnasto' } },
  Kotka: { name: 'Jonne ja Minne', page: 'tickets', url: { en: 'https://jonnejaminne.fi/liput-ja-hinnastot/lipputyypit/' } },
  Kajaani: { name: 'Kajaanin joukkoliikenne', page: 'transport', url: { en: 'https://kajaaninjoukkoliikenne.fi/' } },
  Hameenlinna: { name: 'Hämeenlinnan joukkoliikenne', page: 'transport', url: { en: 'https://hameenlinnanjoukkoliikenne.fi/en/' } },
  Kouvola: { name: 'Koutsi', page: 'transport', url: { en: 'https://www.kouvola.fi/asuminen-ja-ymparisto/kadut-ja-liikenne/joukkoliikenne/' } },
  Mikkeli: { name: 'Mikkeli public transport', page: 'transport', url: { en: 'https://mikkeli.fi/asuminen-ja-ymparisto/liikenne-ja-kadut/joukkoliikenne-2-2/' } },
  Rauma: { name: 'Rauma public transport', page: 'transport', url: { en: 'https://www.rauma.fi/asuminen-ja-ymparisto/kadut-ja-liikenne/joukkoliikenne/' } },
  Vaasa: { name: 'Lifti', page: 'transport', url: { en: 'https://www.vaasa.fi/liikenne-ja-kadut/joukkoliikenne/' } },
  Lappeenranta: { name: 'Lappeenranta public transport', page: 'transport', url: { en: 'https://www.lappeenranta.fi/fi/liikenne-ja-kaupunkiymparisto/joukkoliikenne-ja-muut-liikkumispalvelut' } },
  Salo: { name: 'Salon Paikku', page: 'transport', url: { en: 'https://salonpaikku.fi/' } },
  Raasepori: { name: 'Raasepori public transport', page: 'transport', url: { en: 'https://www.raseborg.fi/fi/liikenne-kadut-ja-yleiset-alueet/joukkoliikenne/' } },
};

/** Every URL above, for the link checker. */
export const ALL_TICKET_URLS = [...new Set(Object.values(TICKET_AUTHORITIES).flatMap(a => Object.values(a.url)))];
