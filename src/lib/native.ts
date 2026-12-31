import { registerPlugin } from '@capacitor/core';
import { getActiveEntries } from './stats';
import type { Entry, Settings } from './types';

/** Плагин нативной части Android (android/.../MoodNativePlugin.kt). */
export interface MoodNativePlugin {
  /** Передаёт снимок данных: настройки, оценки и время напоминания. */
  setSnapshot(options: { snapshot: string }): Promise<void>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  getNotificationPermission(): Promise<{ granted: boolean }>;
  showTestNotification(options: { title: string; body: string }): Promise<{ shown: boolean }>;
}

export const MoodNative = registerPlugin<MoodNativePlugin>('MoodNative');

export interface NativeSnapshot {
  language: Settings['language'];
  reminderEnabled: boolean;
  reminderTime: string;
  /** Активные оценки: дата → оценка. */
  entries: Record<string, number>;
}

/** Сколько последних записей отдаём нативному слою (виджету хватает с запасом). */
const SNAPSHOT_ENTRY_LIMIT = 400;

export function buildNativeSnapshot(settings: Settings, entries: Entry[]): string {
  const scores: Record<string, number> = {};
  for (const entry of getActiveEntries(entries).slice(-SNAPSHOT_ENTRY_LIMIT)) {
    scores[entry.date] = entry.score;
  }
  const payload: NativeSnapshot = {
    language: settings.language,
    reminderEnabled: settings.reminderEnabled,
    reminderTime: settings.reminderTime,
    entries: scores,
  };
  return JSON.stringify(payload);
}
