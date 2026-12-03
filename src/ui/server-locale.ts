import { cookies, headers } from 'next/headers';
import { LOCALE_COOKIE, pickLocale } from '@/i18n';

/** Locale for server components: cookie, then Accept-Language, then English. */
export async function pageLocale() {
  return pickLocale((await cookies()).get(LOCALE_COOKIE)?.value, (await headers()).get('accept-language'));
}

/** Saved colour theme for <html data-theme>, or undefined to follow the device. */
export async function pageTheme(): Promise<'light' | 'dark' | undefined> {
  const v = (await cookies()).get('via-theme')?.value;
  return v === 'light' || v === 'dark' ? v : undefined;
}
