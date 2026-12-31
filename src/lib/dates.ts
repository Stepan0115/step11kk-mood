import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  getDate,
  getMonth,
  getYear,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import type { Language } from './types';

export const WEEK_STARTS_ON = 1 as const; // понедельник
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function toISODate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function fromISODate(iso: string): Date {
  return parseISO(iso);
}

export function isValidISODate(value: string): boolean {
  if (!ISO_RE.test(value)) return false;
  const date = parseISO(value);
  return isValid(date) && format(date, 'yyyy-MM-dd') === value;
}

/** Принимает ДД.ММ.ГГГГ / ДД/ММ/ГГГГ и возвращает YYYY-MM-DD или null. */
export function parseRuDate(value: string): string | null {
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(value.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return toISODate(date);
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

export function addDaysISO(iso: string, amount: number): string {
  return toISODate(addDays(parseISO(iso), amount));
}

export function startOfWeekISO(iso: string): string {
  return toISODate(startOfWeek(parseISO(iso), { weekStartsOn: WEEK_STARTS_ON }));
}

export function endOfWeekISO(iso: string): string {
  return toISODate(endOfWeek(parseISO(iso), { weekStartsOn: WEEK_STARTS_ON }));
}

export function startOfMonthISO(iso: string): string {
  return toISODate(startOfMonth(parseISO(iso)));
}

export function endOfMonthISO(iso: string): string {
  return toISODate(endOfMonth(parseISO(iso)));
}

export function eachDayISO(from: string, to: string): string[] {
  if (from > to) return [];
  return eachDayOfInterval({ start: parseISO(from), end: parseISO(to) }).map(toISODate);
}

export function daysBetweenInclusive(from: string, to: string): number {
  if (from > to) return 0;
  return eachDayISO(from, to).length;
}

export function isFutureISO(iso: string, today: string = todayISO()): boolean {
  return iso > today;
}

// ---------- Форматирование (Intl, локализуется под RU/EN) ----------

function localeOf(lang: Language): string {
  return lang === 'ru' ? 'ru-RU' : 'en-GB';
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** «Вторник, 30 декабря» / «Tuesday, 30 December» */
export function formatLongDate(iso: string, lang: Language): string {
  const text = new Intl.DateTimeFormat(localeOf(lang), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(parseISO(iso));
  return capitalize(text);
}

/** «30 декабря 2026 г.» / «30 December 2026» */
export function formatFullDate(iso: string, lang: Language): string {
  return new Intl.DateTimeFormat(localeOf(lang), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parseISO(iso));
}

/** «Декабрь 2026» / «December 2026» */
export function formatMonthYear(iso: string, lang: Language): string {
  const date = parseISO(iso);
  const month = new Intl.DateTimeFormat(localeOf(lang), { month: 'long' }).format(date);
  return `${capitalize(month)} ${getYear(date)}`;
}

/** «30 дек.» / «30 Dec» */
export function formatDayMonth(iso: string, lang: Language): string {
  return new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short' }).format(parseISO(iso));
}

export function formatShortMonth(iso: string, lang: Language): string {
  return new Intl.DateTimeFormat(localeOf(lang), { month: 'short' }).format(parseISO(iso));
}

/** «30 ноя — 6 дек 2026» */
export function formatRangeLabel(from: string, to: string, lang: Language): string {
  const y1 = getYear(parseISO(from));
  const y2 = getYear(parseISO(to));
  if (from === to) return `${formatDayMonth(from, lang)} ${y2}`;
  if (y1 === y2) return `${formatDayMonth(from, lang)} — ${formatDayMonth(to, lang)} ${y2}`;
  return `${formatDayMonth(from, lang)} ${y1} — ${formatDayMonth(to, lang)} ${y2}`;
}

export function shortWeekdays(lang: Language): string[] {
  return lang === 'ru'
    ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
    : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
}

export interface MonthCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

/** Сетка месяца по неделям с понедельника по воскресенье (включая дни соседних месяцев). */
export function monthGrid(monthISO: string): MonthCell[][] {
  const date = parseISO(monthISO);
  const monthIndex = getMonth(date);
  const start = startOfWeek(startOfMonth(date), { weekStartsOn: WEEK_STARTS_ON });
  const end = endOfWeek(endOfMonth(date), { weekStartsOn: WEEK_STARTS_ON });
  const days = eachDayOfInterval({ start, end });
  const cells: MonthCell[] = days.map((d) => ({
    iso: toISODate(d),
    day: getDate(d),
    inMonth: getMonth(d) === monthIndex,
  }));
  const weeks: MonthCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function dayOfMonth(iso: string): number {
  return getDate(parseISO(iso));
}

export function monthOfYear(iso: string): number {
  return getMonth(parseISO(iso));
}

export function yearOf(iso: string): number {
  return getYear(parseISO(iso));
}

export function minutesFromTime(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Ближайшее будущее срабатывание ежедневного напоминания (локальное время). */
export function nextReminderDate(time: string, now: Date = new Date(), skipToday = false): Date {
  const [h, m] = time.split(':').map(Number);
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  if (skipToday || next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
  return next;
}
