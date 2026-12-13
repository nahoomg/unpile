// Calendar dates without times or zones (SPEC §5.4). Never parse YYYY-MM-DD with `new Date()`.

export interface CivilDate {
  y: number;
  m: number;
  d: number;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function isValidCivilDate(y: number, m: number, d: number): boolean {
  return (
    Number.isInteger(y) &&
    Number.isInteger(m) &&
    Number.isInteger(d) &&
    y >= 1900 &&
    y <= 2999 &&
    m >= 1 &&
    m <= 12 &&
    d >= 1 &&
    d <= daysInMonth(y, m)
  );
}

export function civilDate(y: number, m: number, d: number): CivilDate | null {
  return isValidCivilDate(y, m, d) ? { y, m, d } : null;
}

/** Parses exactly YYYY-MM-DD. */
export function parseIsoDate(text: string): CivilDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (m === null) return null;
  return civilDate(Number(m[1]), Number(m[2]), Number(m[3]));
}

export function formatIsoDate(date: CivilDate): string {
  return `${String(date.y).padStart(4, "0")}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
}

/** Negative when a < b, 0 when equal, positive when a > b. */
export function compareDates(a: CivilDate, b: CivilDate): number {
  return a.y - b.y || a.m - b.m || a.d - b.d;
}

export function sameDate(a: CivilDate, b: CivilDate): boolean {
  return compareDates(a, b) === 0;
}

function toDayNumber(date: CivilDate): number {
  return Math.round(Date.UTC(date.y, date.m - 1, date.d) / 86_400_000);
}

function fromDayNumber(n: number): CivilDate {
  const t = new Date(n * 86_400_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function addDays(date: CivilDate, days: number): CivilDate {
  return fromDayNumber(toDayNumber(date) + days);
}

export function addYears(date: CivilDate, years: number): CivilDate {
  const y = date.y + years;
  return { y, m: date.m, d: Math.min(date.d, daysInMonth(y, date.m)) };
}

/** Whole days from a to b. */
export function daysBetween(a: CivilDate, b: CivilDate): number {
  return toDayNumber(b) - toDayNumber(a);
}

/** 0 is Sunday. */
export function weekday(date: CivilDate): number {
  return (toDayNumber(date) + 4) % 7;
}

/** The device's local date for a moment. */
export function localDate(at: Date): CivilDate {
  return { y: at.getFullYear(), m: at.getMonth() + 1, d: at.getDate() };
}

/** A local wall-clock time on a civil date, as a Date. */
export function localDateTime(date: CivilDate, hours: number, minutes = 0): Date {
  return new Date(date.y, date.m - 1, date.d, hours, minutes, 0, 0);
}

/** The ISO 8601 week (year and week number) containing a date. */
export function isoWeek(date: CivilDate): { year: number; week: number } {
  const n = toDayNumber(date);
  const dow = (weekday(date) + 6) % 7; // Monday 0
  const thursday = fromDayNumber(n - dow + 3);
  const jan1 = toDayNumber({ y: thursday.y, m: 1, d: 1 });
  return { year: thursday.y, week: Math.floor((toDayNumber(thursday) - jan1) / 7) + 1 };
}

/** The Monday starting a date's ISO week. */
export function startOfIsoWeek(date: CivilDate): CivilDate {
  return addDays(date, -((weekday(date) + 6) % 7));
}
