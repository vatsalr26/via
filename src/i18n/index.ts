import type { Locale } from '@/domain/types';
import en, { type Dict } from './en';
import fi from './fi';
import sv from './sv';

export const LOCALES: Locale[] = ['en', 'fi', 'sv'];
export const LOCALE_COOKIE = 'via-lang';
const dicts: Record<Locale, Dict> = { en, fi, sv };

export const dictionary = (l: Locale): Dict => dicts[l];
export const isLocale = (v: unknown): v is Locale => v === 'en' || v === 'fi' || v === 'sv';

/** Locale from cookie, then Accept-Language, then English. */
export function pickLocale(cookie: string | undefined, acceptLanguage: string | null | undefined): Locale {
  if (isLocale(cookie)) return cookie;
  for (const part of (acceptLanguage ?? '').split(',')) {
    const tag = part.split(';')[0]?.trim().slice(0, 2).toLowerCase();
    if (isLocale(tag)) return tag;
  }
  return 'en';
}

export type { Dict };
