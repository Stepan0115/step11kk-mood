import { addMonths } from 'date-fns';
import {
  addDaysISO,
  dayOfMonth,
  daysBetweenInclusive,
  eachDayISO,
  endOfMonthISO,
  endOfWeekISO,
  formatDayMonth,
  formatLongDate,
  formatMonthYear,
  formatRangeLabel,
  formatShortMonth,
  fromISODate,
  isValidISODate,
  startOfMonthISO,
  startOfWeekISO,
  toISODate,
  todayISO,
  yearOf,
} from './dates';
import { isValidScore, MAX_SCORE, MIN_SCORE } from './score';
import type { Entry, Language } from './types';

export type PeriodType = 'week' | 'month' | 'all' | 'custom';

export interface DateRange {
  from: string;
  to: string;
}

export function isActiveEntry(entry: Entry): boolean {
  return !entry.deleted && isValidScore(entry.score) && isValidISODate(entry.date);
}

export function getActiveEntries(entries: Entry[]): Entry[] {
  return entries.filter(isActiveEntry).sort((a, b) => a.date.localeCompare(b.date));
}

export function periodRange(
  type: PeriodType,
  refISO: string,
  entries: Entry[],
  custom?: Partial<DateRange>,
  today: string = todayISO(),
): DateRange | null {
  const ref = isValidISODate(refISO) ? refISO : today;
  switch (type) {
    case 'week':
      return { from: startOfWeekISO(ref), to: endOfWeekISO(ref) };
    case 'month':
      return { from: startOfMonthISO(ref), to: endOfMonthISO(ref) };
    case 'all': {
      const active = getActiveEntries(entries);
      if (active.length === 0) return null;
      const first = active[0].date;
      const last = active[active.length - 1].date;
      return { from: first, to: last > today ? last : today };
    }
    case 'custom': {
      const from = custom?.from;
      const to = custom?.to;
      if (!from || !to || !isValidISODate(from) || !isValidISODate(to)) return null;
      return from <= to ? { from, to } : { from: to, to: from };
    }
  }
}

/** Предыдущий период той же длины (для недели/месяца — календарный предыдущий). */
export function previousRange(type: PeriodType, range: DateRange): DateRange | null {
  if (type === 'all') return null;
  if (type === 'week') {
    return { from: addDaysISO(range.from, -7), to: addDaysISO(range.to, -7) };
  }
  if (type === 'month') {
    const prevStart = startOfMonthISO(addDaysISO(range.from, -1));
    return { from: prevStart, to: endOfMonthISO(prevStart) };
  }
  const length = daysBetweenInclusive(range.from, range.to);
  if (length <= 0) return null;
  return { from: addDaysISO(range.from, -length), to: addDaysISO(range.from, -1) };
}

export function meanOf(entries: Entry[]): number | null {
  if (entries.length === 0) return null;
  let sum = 0;
  for (const entry of entries) sum += entry.score;
  return sum / entries.length;
}

export interface DailyPoint {
  date: string;
  score: number | null;
}

export interface Stats {
  from: string;
  to: string;
  /** Среднее арифметическое по дням с оценками. Пустые дни не учитываются. */
  mean: number | null;
  /** Сколько дней с оценками попало в период. */
  count: number;
  totalDays: number;
  /** distribution[s] — сколько раз выставлена оценка s (индекс 1..10). */
  distribution: number[];
  points: DailyPoint[];
  previousMean: number | null;
  /** mean − previousMean, если есть оба значения. */
  delta: number | null;
}

export function computeStats(entries: Entry[], range: DateRange, prev: DateRange | null = null): Stats {
  const active = getActiveEntries(entries);
  const inRange = active.filter((e) => e.date >= range.from && e.date <= range.to);
  const byDate = new Map(inRange.map((e) => [e.date, e.score]));
  const distribution = new Array<number>(MAX_SCORE + 1).fill(0);
  for (const entry of inRange) distribution[entry.score] += 1;

  const mean = meanOf(inRange);
  const previousMean = prev
    ? meanOf(active.filter((e) => e.date >= prev.from && e.date <= prev.to))
    : null;
  const delta = mean != null && previousMean != null ? mean - previousMean : null;

  const days = eachDayISO(range.from, range.to);
  const points: DailyPoint[] = days.map((date) => ({ date, score: byDate.get(date) ?? null }));

  return {
    from: range.from,
    to: range.to,
    mean,
    count: inRange.length,
    totalDays: days.length,
    distribution,
    points,
    previousMean,
    delta,
  };
}

export type ChartGranularity = 'day' | 'week' | 'month';

export interface ChartBucket {
  key: string;
  label: string;
  fullLabel: string;
  /** Среднее в бакете или null, если записей нет. */
  value: number | null;
  count: number;
}

export interface ChartData {
  granularity: ChartGranularity;
  buckets: ChartBucket[];
}

/**
 * Готовит данные для графика: до 45 дней — по дням, до 200 дней — по неделям,
 * дальше — по месяцам. Значение бакета — среднее арифметическое его записей.
 */
export function buildChart(entries: Entry[], range: DateRange, lang: Language): ChartData {
  const active = getActiveEntries(entries).filter((e) => e.date >= range.from && e.date <= range.to);
  const totalDays = daysBetweenInclusive(range.from, range.to);
  if (totalDays <= 0) return { granularity: 'day', buckets: [] };

  if (totalDays <= 45) {
    const byDate = new Map(active.map((e) => [e.date, e.score]));
    const days = eachDayISO(range.from, range.to);
    const buckets = days.map((date) => {
      const score = byDate.get(date) ?? null;
      return {
        key: date,
        label: days.length <= 14 ? formatDayMonth(date, lang) : String(dayOfMonth(date)),
        fullLabel: formatLongDate(date, lang),
        value: score,
        count: score == null ? 0 : 1,
      };
    });
    return { granularity: 'day', buckets };
  }

  const byDate = new Map(active.map((e) => [e.date, e.score]));
  const bucketMean = (from: string, to: string) => {
    let sum = 0;
    let count = 0;
    for (let d = from; d <= to; d = addDaysISO(d, 1)) {
      const score = byDate.get(d);
      if (score != null) {
        sum += score;
        count += 1;
      }
    }
    return { value: count ? sum / count : null, count };
  };

  if (totalDays <= 200) {
    const buckets: ChartBucket[] = [];
    let cursor = startOfWeekISO(range.from);
    while (cursor <= range.to) {
      const clippedFrom = cursor < range.from ? range.from : cursor;
      const weekEnd = endOfWeekISO(cursor);
      const clippedTo = weekEnd > range.to ? range.to : weekEnd;
      const { value, count } = bucketMean(clippedFrom, clippedTo);
      buckets.push({
        key: cursor,
        label: formatDayMonth(clippedFrom, lang),
        fullLabel: formatRangeLabel(clippedFrom, clippedTo, lang),
        value,
        count,
      });
      cursor = addDaysISO(weekEnd, 1);
    }
    return { granularity: 'week', buckets };
  }

  const buckets: ChartBucket[] = [];
  let monthCursor = startOfMonthISO(range.from);
  while (monthCursor <= range.to) {
    const monthEnd = endOfMonthISO(monthCursor);
    const clippedFrom = monthCursor < range.from ? range.from : monthCursor;
    const clippedTo = monthEnd > range.to ? range.to : monthEnd;
    const { value, count } = bucketMean(clippedFrom, clippedTo);
    const spansYears = yearOf(range.from) !== yearOf(range.to);
    buckets.push({
      key: monthCursor,
      label: spansYears
        ? `${formatShortMonth(monthCursor, lang)} ${String(yearOf(monthCursor)).slice(-2)}`
        : formatShortMonth(monthCursor, lang),
      fullLabel: formatMonthYear(monthCursor, lang),
      value,
      count,
    });
    monthCursor = toISODate(addMonths(fromISODate(monthCursor), 1));
  }
  return { granularity: 'month', buckets };
}

export { MAX_SCORE, MIN_SCORE };
