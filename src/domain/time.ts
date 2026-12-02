// Time helpers. Every time shown to users is in Finnish time (Europe/Helsinki),
// whatever the device's own time zone is.

export const TZ = 'Europe/Helsinki';

/** ISO 8601 duration ("PT1M30S", "-PT20S", "P1DT2H") to seconds. Null if unparseable. */
export function parseDurationSec(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const m = /^(-)?P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(-?\d+(?:\.\d+)?)H)?(?:(-?\d+(?:\.\d+)?)M)?(?:(-?\d+(?:\.\d+)?)S)?)?$/.exec(iso.trim());
  if (!m || iso.trim() === 'P' || iso.trim() === 'PT') return null;
  const [, neg, d, h, min, s] = m;
  const total = Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0);
  return Math.round(neg ? -total : total);
}

const offsetFmt = new Intl.DateTimeFormat('en', { timeZone: TZ, timeZoneName: 'longOffset' });

/** Helsinki UTC offset in minutes at an instant (120 in winter, 180 in summer). */
export function helsinkiOffsetMin(at: Date): number {
  const name = offsetFmt.formatToParts(at).find(p => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-])(\d{2}):?(\d{2})?/.exec(name);
  if (!m) return 0;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

const fmtOffset = (min: number) => `${min < 0 ? '-' : '+'}${String(Math.floor(Math.abs(min) / 60)).padStart(2, '0')}:${String(Math.abs(min) % 60).padStart(2, '0')}`;

/**
 * "YYYY-MM-DDTHH:mm" read as Helsinki wall-clock time -> ISO string with offset.
 * In the spring gap (03:00–03:59 does not exist) the time moves forward one hour.
 * In the autumn overlap (03:00–03:59 happens twice) the first occurrence is used.
 */
export function helsinkiLocalToISO(local: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) throw new Error(`Invalid local time: ${local}`);
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  const wallUtc = Date.UTC(y, mo - 1, d, h, mi);
  // Try both possible offsets; keep those that map back to the same wall time.
  const candidates = [180, 120]
    .map(off => wallUtc - off * 60_000)
    .filter(t => helsinkiOffsetMin(new Date(t)) * 60_000 === wallUtc - t)
    .sort((a, b) => a - b);
  if (candidates.length) {
    const t = candidates[0]!;
    return `${local}:00${fmtOffset((wallUtc - t) / 60_000)}`;
  }
  // Nonexistent time (spring forward): move one hour later.
  const later = new Date(wallUtc + 3_600_000).toISOString().slice(0, 16);
  return helsinkiLocalToISO(later);
}

const partsFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Instant -> "YYYY-MM-DDTHH:mm" in Helsinki. */
export function toHelsinkiLocal(at: Date | number | string): string {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(at)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Helsinki calendar date "YYYY-MM-DD" of an instant. */
export const helsinkiDate = (at: Date | number | string) => toHelsinkiLocal(at).slice(0, 10);

const tag = (locale: string) => (locale === 'fi' ? 'fi-FI' : locale === 'sv' ? 'sv-FI' : 'en-GB');

/** "08:42" in Helsinki time. */
export function formatClock(at: Date | number | string): string {
  return toHelsinkiLocal(at).slice(11, 16);
}

/** "Thu 3 Dec" / "to 3.12." / "tors 3.12." */
export function formatDay(at: Date | number | string, locale: string): string {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: TZ, weekday: 'short', day: 'numeric', month: locale === 'en' ? 'short' : 'numeric' }).format(new Date(at));
}

/** Long date for headings and calendar entries. */
export function formatLongDate(at: Date | number | string, locale: string): string {
  return new Intl.DateTimeFormat(tag(locale), { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(at));
}

/** Whole minutes from now until `at` (negative when in the past), rounded down like station displays. */
export function minutesUntil(at: number | string, now = Date.now()): number {
  return Math.floor((new Date(at).getTime() - now) / 60_000);
}

/** Seconds -> { h, m } rounded to the nearest minute. */
export function splitDuration(sec: number) {
  const total = Math.max(0, Math.round(sec / 60));
  return { h: Math.floor(total / 60), m: total % 60 };
}

/** Best available time of a TimePoint. */
export const bestTime = (t: { scheduled: string; estimated?: string }) => t.estimated ?? t.scheduled;

/** True when the Helsinki calendar days of two instants differ. */
export const differentDay = (a: string | number, b: string | number) => helsinkiDate(a) !== helsinkiDate(b);
