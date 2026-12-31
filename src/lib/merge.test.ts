import { describe, expect, it } from 'vitest';
import { entriesDiffer, entriesToPush, mergeEntries, remoteToEntry } from './merge';
import type { Entry } from './types';

function entry(date: string, score: number, updatedAt: string, deleted = false): Entry {
  return { date, score, note: '', createdAt: '2026-12-01T00:00:00.000Z', updatedAt, ...(deleted ? { deleted: true } : {}) };
}

describe('mergeEntries', () => {
  it('picks the freshest version per date, including tombstones', () => {
    const local = [
      entry('2026-12-30', 5, '2026-12-30T10:00:00.000Z'),
      entry('2026-12-29', 8, '2026-12-29T21:00:00.000Z'),
      entry('2026-12-28', 3, '2026-12-28T12:00:00.000Z'),
    ];
    const remote = [
      entry('2026-12-30', 9, '2026-12-30T11:00:00.000Z'),
      entry('2026-12-29', 2, '2026-12-29T20:00:00.000Z'),
      entry('2026-12-28', 3, '2026-12-28T12:00:00.000Z', true),
      entry('2026-12-27', 7, '2026-12-27T12:00:00.000Z'),
    ];
    const merged = mergeEntries(local, remote);
    expect(merged.map((e) => [e.date, e.score, Boolean(e.deleted)])).toEqual([
      ['2026-12-27', 7, false],
      ['2026-12-28', 3, true], // удаление новее — побеждает
      ['2026-12-29', 8, false], // локальная правка новее
      ['2026-12-30', 9, false], // облачная правка новее
    ]);
  });

  it('is idempotent', () => {
    const local = [entry('2026-12-30', 5, '2026-12-30T10:00:00.000Z')];
    const remote = [entry('2026-12-30', 7, '2026-12-30T11:00:00.000Z')];
    const once = mergeEntries(local, remote);
    expect(mergeEntries(once, remote)).toEqual(once);
    expect(mergeEntries(once, local)).toEqual(once);
  });
});

describe('entriesToPush', () => {
  it('pushes local entries that are newer or missing remotely', () => {
    const local = [
      entry('2026-12-30', 5, '2026-12-30T12:00:00.000Z'),
      entry('2026-12-29', 8, '2026-12-29T20:00:00.000Z'),
      entry('2026-12-28', 1, '2026-12-28T12:00:00.000Z', true),
    ];
    const remote = [
      entry('2026-12-30', 9, '2026-12-30T11:00:00.000Z'),
      entry('2026-12-29', 2, '2026-12-29T21:00:00.000Z'),
    ];
    expect(entriesToPush(local, remote).map((e) => e.date)).toEqual(['2026-12-30', '2026-12-28']);
  });
});

describe('entriesDiffer', () => {
  it('detects changes in content, timestamps and tombstones', () => {
    const a = [entry('2026-12-30', 5, '2026-12-30T10:00:00.000Z')];
    expect(entriesDiffer(a, [...a])).toBe(false);
    expect(entriesDiffer(a, [entry('2026-12-30', 5, '2026-12-30T11:00:00.000Z')])).toBe(true);
    expect(entriesDiffer(a, [entry('2026-12-30', 6, '2026-12-30T10:00:00.000Z')])).toBe(true);
    expect(entriesDiffer(a, [entry('2026-12-30', 5, '2026-12-30T10:00:00.000Z', true)])).toBe(true);
    expect(entriesDiffer(a, [])).toBe(true);
  });
});

describe('remoteToEntry', () => {
  it('maps database columns to an Entry', () => {
    expect(
      remoteToEntry({
        user_id: 'u1',
        date: '2026-12-30',
        score: 7,
        note: 'ok',
        created_at: '2026-12-30T10:00:00.000Z',
        updated_at: '2026-12-30T11:00:00.000Z',
        deleted: false,
      }),
    ).toEqual({
      date: '2026-12-30',
      score: 7,
      note: 'ok',
      createdAt: '2026-12-30T10:00:00.000Z',
      updatedAt: '2026-12-30T11:00:00.000Z',
      deleted: undefined,
    });
  });
});
