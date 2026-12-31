import type { Entry, RemoteEntry } from './types';

export function remoteToEntry(row: RemoteEntry): Entry {
  return {
    date: row.date,
    score: row.score,
    note: row.note ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deleted: row.deleted || undefined,
  };
}

/**
 * Слияние локальных и облачных записей: для каждой даты побеждает
 * запись с более поздним updatedAt (last write wins), включая надгробия.
 */
export function mergeEntries(local: Entry[], remote: Entry[]): Entry[] {
  const byDate = new Map<string, Entry>();
  for (const entry of local) byDate.set(entry.date, entry);
  for (const entry of remote) {
    const current = byDate.get(entry.date);
    if (
      !current ||
      entry.updatedAt > current.updatedAt ||
      (entry.updatedAt === current.updatedAt && entry.deleted && !current.deleted)
    ) {
      byDate.set(entry.date, entry);
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Локальные записи, которые новее облачных (или которых в облаке нет) — их нужно отправить. */
export function entriesToPush(local: Entry[], remote: Entry[]): Entry[] {
  const remoteByDate = new Map(remote.map((entry) => [entry.date, entry]));
  return local.filter((entry) => {
    const other = remoteByDate.get(entry.date);
    return !other || entry.updatedAt > other.updatedAt;
  });
}

/** Изменились ли данные так, что это нужно записать в локальную БД. */
export function entriesDiffer(a: Entry[], b: Entry[]): boolean {
  if (a.length !== b.length) return true;
  const map = new Map(a.map((entry) => [entry.date, entry]));
  for (const entry of b) {
    const other = map.get(entry.date);
    if (
      !other ||
      other.score !== entry.score ||
      other.note !== entry.note ||
      other.updatedAt !== entry.updatedAt ||
      Boolean(other.deleted) !== Boolean(entry.deleted)
    ) {
      return true;
    }
  }
  return false;
}
