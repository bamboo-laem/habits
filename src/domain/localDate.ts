/** A calendar day such as "2026-12-24". It has no time zone, so a late-night check-in stays on its day. */
export type LocalDate = string & { readonly __brand: 'LocalDate' };
/** 0 = Sunday … 6 = Saturday, matching Date.getDay(). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type WeekStart = 0 | 1;

const MS_PER_DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

// Arithmetic runs in UTC, where every day is exactly 24 hours, so daylight saving cannot skip a day.
const toUtc = (date: LocalDate) => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10) as LocalDate;

export function isLocalDate(text: string): text is LocalDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const ms = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(ms) && fromUtc(ms) === text;
}

export function localDate(text: string): LocalDate {
  if (!isLocalDate(text)) throw new Error(`Not a calendar date: ${text}`);
  return text;
}

/** The day it is on this device's clock. */
export const localDateOf = (now: Date): LocalDate =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` as LocalDate;

export const addDays = (date: LocalDate, days: number) => fromUtc(toUtc(date) + days * MS_PER_DAY);
export const daysBetween = (from: LocalDate, to: LocalDate) => (toUtc(to) - toUtc(from)) / MS_PER_DAY;
export const weekdayOf = (date: LocalDate) => new Date(toUtc(date)).getUTCDay() as Weekday;
export const startOfWeek = (date: LocalDate, weekStart: WeekStart) =>
  addDays(date, -((weekdayOf(date) - weekStart + 7) % 7));
export const startOfMonth = (date: LocalDate) => `${date.slice(0, 7)}-01` as LocalDate;

export function addMonths(monthStart: LocalDate, months: number): LocalDate {
  const d = new Date(toUtc(monthStart));
  return fromUtc(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
}

export function eachDay(from: LocalDate, to: LocalDate): LocalDate[] {
  return Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));
}

export const weekdaysFrom = (weekStart: WeekStart) =>
  Array.from({ length: 7 }, (_, i) => ((weekStart + i) % 7) as Weekday);

/** Kept, because making one takes longer than all else that a tap does. */
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options);
  const formatter = formatters.get(key) ?? new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' });
  formatters.set(key, formatter);
  return formatter;
}

export const formatDate = (date: LocalDate, options: Intl.DateTimeFormatOptions) => formatterFor(options).format(toUtc(date));
/** Leaves out what both dates share, such as the month in "Dec 12 – 25". */
export const formatDates = (from: LocalDate, to: LocalDate, options: Intl.DateTimeFormatOptions) =>
  formatterFor(options).formatRange(toUtc(from), toUtc(to));
