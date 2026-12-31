import { describe, expect, it } from 'vitest';
import {
  addDaysISO,
  eachDayISO,
  formatLongDate,
  formatMonthYear,
  formatRangeLabel,
  isValidISODate,
  monthGrid,
  nextReminderDate,
  parseRuDate,
  startOfWeekISO,
  todayISO,
} from './dates';

describe('dates', () => {
  it('validates ISO dates strictly', () => {
    expect(isValidISODate('2026-12-31')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('31.12.2026')).toBe(false);
    expect(isValidISODate('')).toBe(false);
  });

  it('parses Russian dates', () => {
    expect(parseRuDate('30.12.2026')).toBe('2026-12-30');
    expect(parseRuDate('5/1/2026')).toBe('2026-01-05');
    expect(parseRuDate('31.02.2026')).toBeNull();
    expect(parseRuDate('abc')).toBeNull();
  });

  it('starts the week on Monday', () => {
    // 30 декабря 2026 — среда
    expect(startOfWeekISO('2026-12-30')).toBe('2026-12-28');
    // воскресенье относится к той же неделе
    expect(startOfWeekISO('2027-01-03')).toBe('2026-12-28');
    // понедельник — сам себе старт
    expect(startOfWeekISO('2026-12-28')).toBe('2026-12-28');
  });

  it('handles day arithmetic across month and year boundaries', () => {
    expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysISO('2027-01-01', -1)).toBe('2026-12-31');
    expect(eachDayISO('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(eachDayISO('2027-01-02', '2026-12-30')).toEqual([]);
  });

  it('builds a month grid with full weeks starting Monday', () => {
    const weeks = monthGrid('2026-12-15');
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0][0].iso).toBe('2026-11-30'); // понедельник перед 1 декабря
    expect(weeks[0][0].inMonth).toBe(false);
    expect(weeks.flat().some((cell) => cell.iso === '2026-12-31' && cell.inMonth)).toBe(true);
    // каждая следующая строка начинается с понедельника
    for (const week of weeks) {
      expect(new Date(`${week[0].iso}T12:00:00`).getDay()).toBe(1);
    }
  });

  it('formats dates in Russian and English', () => {
    expect(formatLongDate('2026-12-30', 'ru')).toBe('Среда, 30 декабря');
    expect(formatLongDate('2026-12-30', 'en')).toBe('Wednesday 30 December');
    expect(formatMonthYear('2026-12-30', 'ru')).toBe('Декабрь 2026');
    expect(formatMonthYear('2026-12-30', 'en')).toBe('December 2026');
    expect(formatRangeLabel('2026-12-28', '2027-01-03', 'ru')).toContain('2026');
    expect(formatRangeLabel('2026-12-28', '2027-01-03', 'ru')).toContain('2027');
  });

  it('computes the next reminder moment', () => {
    const now = new Date(2026, 11, 30, 22, 0, 0);
    const sameDay = nextReminderDate('23:00', now, false);
    expect(sameDay.getDate()).toBe(30);
    expect(sameDay.getHours()).toBe(23);

    const passed = nextReminderDate('21:00', now, false);
    expect(passed.getDate()).toBe(31);

    const skippedToday = nextReminderDate('23:00', now, true);
    expect(skippedToday.getDate()).toBe(31);
  });

  it('formats today consistently', () => {
    expect(todayISO(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
  });
});
