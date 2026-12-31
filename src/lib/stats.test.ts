import { describe, expect, it } from 'vitest';
import {
  buildChart,
  computeStats,
  getActiveEntries,
  periodRange,
  previousRange,
} from './stats';
import type { Entry } from './types';

function entry(date: string, score: number, deleted = false): Entry {
  return {
    date,
    score,
    note: '',
    createdAt: `${date}T10:00:00.000Z`,
    updatedAt: `${date}T10:00:00.000Z`,
    ...(deleted ? { deleted: true } : {}),
  };
}

// Декабрь 2026: 1 декабря — вторник, 28 декабря — понедельник, 31 декабря — четверг.
const entries: Entry[] = [
  entry('2026-12-01', 4),
  entry('2026-12-27', 6), // воскресенье прошлой недели
  entry('2026-12-28', 8), // понедельник
  entry('2026-12-30', 10), // среда
  entry('2026-12-30', 1, true), // надгробие — не считается
];

describe('periodRange', () => {
  it('week is Monday–Sunday', () => {
    expect(periodRange('week', '2026-12-30', entries)).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });

  it('month is the calendar month', () => {
    expect(periodRange('month', '2026-12-15', entries)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('all time spans from first entry to today', () => {
    expect(periodRange('all', '2026-12-30', entries, undefined, '2026-12-31')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(periodRange('all', '2026-12-30', [], undefined, '2026-12-31')).toBeNull();
  });

  it('custom normalizes reversed ranges and rejects invalid ones', () => {
    expect(
      periodRange('custom', '2026-12-30', entries, { from: '2026-12-10', to: '2026-12-01' }),
    ).toEqual({ from: '2026-12-01', to: '2026-12-10' });
    expect(periodRange('custom', '2026-12-30', entries, { from: 'nope', to: '2026-12-01' })).toBeNull();
  });
});

describe('previousRange', () => {
  it('shifts weeks by 7 days', () => {
    expect(previousRange('week', { from: '2026-12-28', to: '2027-01-03' })).toEqual({
      from: '2026-12-21',
      to: '2026-12-27',
    });
  });

  it('uses the previous calendar month', () => {
    expect(previousRange('month', { from: '2026-03-01', to: '2026-03-31' })).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(previousRange('month', { from: '2026-01-01', to: '2026-01-31' })).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
  });

  it('keeps custom ranges the same length', () => {
    expect(previousRange('custom', { from: '2026-12-11', to: '2026-12-20' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-10',
    });
  });

  it('has no previous range for all time', () => {
    expect(previousRange('all', { from: '2026-12-01', to: '2026-12-31' })).toBeNull();
  });
});

describe('computeStats', () => {
  it('averages only days with scores', () => {
    const range = { from: '2026-12-28', to: '2026-12-31' };
    const stats = computeStats(entries, range, { from: '2026-12-01', to: '2026-12-27' });
    expect(stats.count).toBe(2);
    expect(stats.totalDays).toBe(4);
    expect(stats.mean).toBe(9); // (8 + 10) / 2, пустые дни и надгробие не в счёт
    expect(stats.distribution[8]).toBe(1);
    expect(stats.distribution[10]).toBe(1);
    expect(stats.distribution[1]).toBe(0);
    expect(stats.previousMean).toBe(5); // (4 + 6) / 2
    expect(stats.delta).toBe(4);
    expect(stats.points).toHaveLength(4);
    expect(stats.points[0]).toEqual({ date: '2026-12-28', score: 8 });
    expect(stats.points[1]).toEqual({ date: '2026-12-29', score: null });
  });

  it('returns null mean and delta for an empty period', () => {
    const stats = computeStats(entries, { from: '2026-11-01', to: '2026-11-30' }, null);
    expect(stats.mean).toBeNull();
    expect(stats.count).toBe(0);
    expect(stats.delta).toBeNull();
    expect(stats.totalDays).toBe(30);
  });

  it('ignores deleted and invalid entries', () => {
    const dirty: Entry[] = [
      entry('2026-12-01', 10, true),
      { ...entry('2026-12-02', 5), score: 99 },
      entry('2026-12-03', 7),
    ];
    expect(getActiveEntries(dirty).map((e) => e.date)).toEqual(['2026-12-03']);
  });

  it('monthly average counts calendar month only', () => {
    const range = { from: '2026-12-01', to: '2026-12-31' };
    const stats = computeStats(entries, range, null);
    expect(stats.count).toBe(4);
    expect(stats.mean).toBeCloseTo((4 + 6 + 8 + 10) / 4, 10);
    expect(stats.totalDays).toBe(31);
  });
});

describe('buildChart', () => {
  it('uses daily buckets for a week', () => {
    const chart = buildChart(entries, { from: '2026-12-28', to: '2027-01-03' }, 'ru');
    expect(chart.granularity).toBe('day');
    expect(chart.buckets).toHaveLength(7);
    expect(chart.buckets[0]).toMatchObject({ key: '2026-12-28', value: 8, count: 1 });
    expect(chart.buckets[1].value).toBeNull();
    expect(chart.buckets[2]).toMatchObject({ key: '2026-12-30', value: 10 });
  });

  it('uses weekly buckets for a quarter', () => {
    const chart = buildChart(entries, { from: '2026-10-01', to: '2026-12-31' }, 'ru');
    expect(chart.granularity).toBe('week');
    expect(chart.buckets.length).toBeGreaterThan(10);
    expect(chart.buckets.length).toBeLessThan(20);
    const total = chart.buckets.reduce((sum, bucket) => sum + bucket.count, 0);
    expect(total).toBe(4); // все активные записи попали ровно в один бакет
  });

  it('uses monthly buckets for long ranges', () => {
    const chart = buildChart(entries, { from: '2025-01-01', to: '2026-12-31' }, 'ru');
    expect(chart.granularity).toBe('month');
    expect(chart.buckets).toHaveLength(24);
    expect(chart.buckets[23].key).toBe('2026-12-01');
    expect(chart.buckets[23].value).toBeCloseTo((4 + 6 + 8 + 10) / 4, 10);
  });
});
