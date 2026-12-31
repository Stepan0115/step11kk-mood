import Dexie, { type Table } from 'dexie';
import type { ImportPlan } from './backup';
import { MAX_NOTE_LENGTH } from './backup';
import { isFutureISO, isValidISODate, todayISO } from './dates';
import { isValidScore } from './score';
import { createDefaultSettings, normalizeSettings } from './settings';
import type { Entry, Settings } from './types';

export class MoodDatabase extends Dexie {
  entries!: Table<Entry, string>;
  settings!: Table<{ key: string; value: Settings }, string>;

  constructor(name = 'step11kk-mood') {
    super(name);
    this.version(1).stores({
      entries: 'date, updatedAt',
      settings: 'key',
    });
  }
}

export const db = new MoodDatabase();

const SETTINGS_KEY = 'app';

export async function loadSettings(): Promise<Settings> {
  const row = await db.settings.get(SETTINGS_KEY);
  return row ? normalizeSettings(row.value) : createDefaultSettings();
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  return db.transaction('rw', db.settings, async () => {
    const current = await loadSettings();
    const next: Settings = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await db.settings.put({ key: SETTINGS_KEY, value: next });
    return next;
  });
}

export async function saveEntry(date: string, score: number, note: string): Promise<Entry> {
  if (!isValidISODate(date)) throw new Error('invalid_date');
  if (isFutureISO(date, todayISO())) throw new Error('future_date');
  if (!isValidScore(score)) throw new Error('invalid_score');

  return db.transaction('rw', db.entries, async () => {
    const now = new Date().toISOString();
    const existing = await db.entries.get(date);
    const next: Entry = {
      date,
      score,
      note: note.trim().slice(0, MAX_NOTE_LENGTH),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      deleted: false,
    };
    await db.entries.put(next);
    return next;
  });
}

export async function deleteEntry(date: string): Promise<void> {
  await db.transaction('rw', db.entries, async () => {
    const existing = await db.entries.get(date);
    if (!existing || existing.deleted) return;
    await db.entries.put({ ...existing, deleted: true, updatedAt: new Date().toISOString() });
  });
}

/** Применяет план импорта одной транзакцией. */
export async function applyImportPlan(plan: ImportPlan): Promise<void> {
  await db.transaction('rw', db.entries, async () => {
    if (plan.toPut.length) await db.entries.bulkPut(plan.toPut);
    if (plan.toTombstone.length) await db.entries.bulkPut(plan.toTombstone);
  });
}

/** Удаляет все записи, оставляя надгробия для синхронизации. */
export async function tombstoneAllEntries(): Promise<number> {
  return db.transaction('rw', db.entries, async () => {
    const now = new Date().toISOString();
    const active = await db.entries.filter((entry) => !entry.deleted).toArray();
    if (active.length) {
      await db.entries.bulkPut(active.map((entry) => ({ ...entry, deleted: true, updatedAt: now })));
    }
    return active.length;
  });
}

/** Записывает записи, полученные из облака (без изменения updatedAt). */
export async function putMergedEntries(entries: Entry[]): Promise<void> {
  if (!entries.length) return;
  await db.entries.bulkPut(entries);
}
