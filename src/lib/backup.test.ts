import { describe, expect, it } from 'vitest';
import {
  buildCSV,
  buildJSONBackup,
  buildMarkdownReport,
  parseCSV,
  parseImportFile,
  parseJSONBackup,
  planImport,
} from './backup';
import { createDefaultSettings } from './settings';
import type { Entry } from './types';

const NOW = new Date('2026-12-31T12:00:00.000Z');

function makeEntry(date: string, score: number, note = '', deleted = false): Entry {
  return {
    date,
    score,
    note,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-02T09:00:00.000Z',
    ...(deleted ? { deleted: true } : {}),
  };
}

const entries: Entry[] = [
  makeEntry('2026-12-30', 10, 'Отличный день, много успел'),
  makeEntry('2026-12-29', 4, 'Устал, но "выдохнул"\nи поспал'),
  makeEntry('2026-12-28', 7, ''),
  makeEntry('2026-12-27', 1, 'удалённая', true),
];

describe('JSON backup', () => {
  it('exports active entries and settings, and imports them back', () => {
    const settings = { ...createDefaultSettings(NOW), reminderTime: '21:30', theme: 'dark' as const };
    const json = buildJSONBackup(entries, settings, NOW);
    const parsed = JSON.parse(json);
    expect(parsed.app).toBe('step11kk-mood');
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.entries).toHaveLength(3);
    expect(parsed.entries.some((e: { date: string }) => e.date === '2026-12-27')).toBe(false);
    expect(parsed.settings.reminderTime).toBe('21:30');
    expect(parsed.settings.theme).toBe('dark');

    const back = parseJSONBackup(json, NOW);
    expect(back.problems).toEqual([]);
    expect(back.entries.map((e) => [e.date, e.score, e.note])).toEqual([
      ['2026-12-28', 7, ''],
      ['2026-12-29', 4, 'Устал, но "выдохнул"\nи поспал'],
      ['2026-12-30', 10, 'Отличный день, много успел'],
    ]);
    expect(back.entries[0].updatedAt).toBe('2026-12-02T09:00:00.000Z');
    expect(back.settings).toMatchObject({ reminderTime: '21:30', theme: 'dark' });
  });

  it('reports invalid JSON, wrong format and empty file', () => {
    expect(parseJSONBackup('{oops').problems[0].code).toBe('invalid_json');
    expect(parseJSONBackup('{"foo": 1}').problems[0].code).toBe('invalid_format');
    expect(parseJSONBackup('   ').problems[0].code).toBe('empty');
    expect(parseJSONBackup('{"entries": []}').problems[0].code).toBe('no_entries');
  });

  it('collects row problems but keeps valid rows', () => {
    const text = JSON.stringify({
      entries: [
        { date: '2026-12-30', score: 7 },
        { date: '2026-02-30', score: 5 },
        { date: '2026-12-29', score: 11 },
        { date: '2026-12-28', score: '8', note: 42 },
        'nonsense',
      ],
    });
    const parsed = parseJSONBackup(text, NOW);
    expect(parsed.entries.map((e) => [e.date, e.score, e.note])).toEqual([
      ['2026-12-28', 8, ''],
      ['2026-12-30', 7, ''],
    ]);
    expect(parsed.problems.map((p) => [p.row, p.code])).toEqual([
      [2, 'invalid_date'],
      [3, 'invalid_score'],
      [5, 'invalid_format'],
    ]);
  });

  it('accepts a bare array and Russian dates, keeps the last duplicate', () => {
    const parsed = parseJSONBackup(
      JSON.stringify([
        { date: '30.12.2026', score: 3 },
        { date: '2026-12-30', score: 9 },
        { date: '2026-12-29', score: 5 },
      ]),
      NOW,
    );
    expect(parsed.problems).toEqual([]);
    expect(parsed.entries.map((e) => [e.date, e.score])).toEqual([
      ['2026-12-29', 5],
      ['2026-12-30', 9],
    ]);
  });
});

describe('CSV backup', () => {
  it('round-trips quotes, commas and newlines', () => {
    const csv = buildCSV(entries);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('date,score,note');
    const parsed = parseCSV(csv, { now: NOW });
    expect(parsed.problems).toEqual([]);
    expect(parsed.entries.map((e) => [e.date, e.score, e.note])).toEqual([
      ['2026-12-28', 7, ''],
      ['2026-12-29', 4, 'Устал, но "выдохнул"\nи поспал'],
      ['2026-12-30', 10, 'Отличный день, много успел'],
    ]);
    expect(parsed.entries[0].updatedAt).toBe(NOW.toISOString());
  });

  it('parses semicolon-separated files with Russian headers and dates', () => {
    const csv = [
      'Дата;Оценка;Заметка',
      '30.12.2026;9;"Хороший день; даже отличный"',
      '29.12.2026;5,0;',
      '',
    ].join('\r\n');
    const parsed = parseCSV(csv, { now: NOW });
    expect(parsed.problems).toEqual([]);
    expect(parsed.entries.map((e) => [e.date, e.score, e.note])).toEqual([
      ['2026-12-29', 5, ''],
      ['2026-12-30', 9, 'Хороший день; даже отличный'],
    ]);
  });

  it('parses files without a header and reports broken rows', () => {
    const csv = '2026-12-30,8,ok\n31.12.2026,15,too high\nnot-a-date,5,\n2026-12-29,7';
    const parsed = parseCSV(csv, { now: NOW });
    expect(parsed.entries.map((e) => [e.date, e.score, e.note])).toEqual([
      ['2026-12-29', 7, ''],
      ['2026-12-30', 8, 'ok'],
    ]);
    expect(parsed.problems.map((p) => [p.row, p.code])).toEqual([
      [2, 'invalid_score'],
      [3, 'invalid_date'],
    ]);
  });

  it('detects format by file extension or content', () => {
    expect(parseImportFile('date,score,note\n2026-12-30,7,', 'mood.csv', NOW).entries).toHaveLength(1);
    expect(parseImportFile('{"entries":[{"date":"2026-12-30","score":7}]}', 'backup.json', NOW).entries).toHaveLength(1);
    expect(parseImportFile('[{"date":"2026-12-30","score":7}]', 'backup.txt', NOW).entries).toHaveLength(1);
  });
});

describe('planImport', () => {
  const existing: Entry[] = [
    makeEntry('2026-12-28', 7, ''),
    makeEntry('2026-12-29', 4, 'старая заметка'),
    makeEntry('2026-12-27', 1, '', true),
  ];
  const incoming = [
    { date: '2026-12-28', score: 7, note: '', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() },
    { date: '2026-12-29', score: 9, note: 'новая заметка', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() },
    { date: '2026-12-30', score: 10, note: 'добавлена', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() },
    { date: '2026-12-27', score: 5, note: 'восстановлена', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() },
  ];

  it('merge keeps existing entries, updates changed ones and restores tombstones', () => {
    const plan = planImport(existing, incoming, 'merge', NOW);
    expect(plan.added.map((e) => e.date)).toEqual(['2026-12-30']);
    expect(plan.updated.map((e) => e.date)).toEqual(['2026-12-27', '2026-12-29']);
    expect(plan.unchanged.map((e) => e.date)).toEqual(['2026-12-28']);
    expect(plan.removed).toEqual([]);
    expect(plan.toTombstone).toEqual([]);
    expect(plan.toPut).toHaveLength(3);
    const restored = plan.toPut.find((e) => e.date === '2026-12-27');
    expect(restored).toMatchObject({ score: 5, deleted: false, updatedAt: NOW.toISOString() });
    const updated = plan.toPut.find((e) => e.date === '2026-12-29');
    expect(updated).toMatchObject({ score: 9, createdAt: existing[1].createdAt, updatedAt: NOW.toISOString() });
  });

  it('replace removes entries missing from the file via tombstones', () => {
    const plan = planImport(existing, incoming, 'replace', NOW);
    expect(plan.added.map((e) => e.date)).toEqual(['2026-12-27', '2026-12-30']);
    expect(plan.updated.map((e) => e.date)).toEqual(['2026-12-29']);
    expect(plan.unchanged.map((e) => e.date)).toEqual(['2026-12-28']);
    expect(plan.removed).toEqual([]);

    const smaller = planImport(existing, incoming.slice(0, 1), 'replace', NOW);
    expect(smaller.removed).toEqual(['2026-12-29']);
    expect(smaller.toTombstone).toHaveLength(1);
    expect(smaller.toTombstone[0]).toMatchObject({ date: '2026-12-29', deleted: true });
  });
});

describe('Markdown report', () => {
  it('contains period, average, distribution and day rows', () => {
    const md = buildMarkdownReport(entries, { from: '2026-12-28', to: '2026-12-31' }, 'ru', NOW);
    expect(md).toContain('Средняя оценка:** 7,0 из 10');
    expect(md).toContain('Заполнено дней:** 3 из 4');
    expect(md).toContain('| 10 | 🤩 | Лучший день | 1 |');
    expect(md).toContain('Отличный день, много успел');
    expect(md).toContain('3 из 4');
  });

  it('escapes pipes and newlines in notes and writes empty-period text', () => {
    const tricky: Entry[] = [makeEntry('2026-12-30', 6, 'a | b\nc')];
    const md = buildMarkdownReport(tricky, { from: '2026-12-30', to: '2026-12-30' }, 'en', NOW);
    expect(md).toContain('a \\| b<br>c');
    const empty = buildMarkdownReport(entries, { from: '2026-11-01', to: '2026-11-30' }, 'en', NOW);
    expect(empty).toContain('No entries for the selected period.');
  });
});
