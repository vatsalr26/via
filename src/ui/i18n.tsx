'use client';
import { createContext, useContext } from 'react';
import type { Locale } from '@/domain/types';
import { dictionary } from '@/i18n';
import type { Dict } from '@/i18n/en';

const Ctx = createContext<{ locale: Locale; t: Dict } | null>(null);

/**
 * Strings include formatting functions, which cannot cross the server/client boundary,
 * so the client looks the dictionary up by locale. All three together are about 9 KB gzipped.
 */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={{ locale, t: dictionary(locale) }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}
