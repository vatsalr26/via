import { cookies, headers } from 'next/headers';
import { LOCALE_COOKIE, pickLocale } from '@/i18n';

/** Locale for server components: cookie, then Accept-Language, then English. */
export async function pageLocale() {
  return pickLocale((await cookies()).get(LOCALE_COOKIE)?.value, (await headers()).get('accept-language'));
}
