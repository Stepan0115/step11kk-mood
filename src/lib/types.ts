export type Language = 'ru' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';
export type Density = 'comfy' | 'compact';

/** Одна запись дневника — одна календарная дата. */
export interface Entry {
  /** Локальная дата в формате YYYY-MM-DD. Первичный ключ. */
  date: string;
  /** Оценка дня от 1 (худший) до 10 (лучший). */
  score: number;
  /** Короткая заметка, может быть пустой. */
  note: string;
  createdAt: string;
  updatedAt: string;
  /** Надгробие для синхронизации: запись удалена, но должна доехать до облака. */
  deleted?: boolean;
}

export interface Settings {
  theme: ThemeMode;
  density: Density;
  language: Language;
  reminderEnabled: boolean;
  /** Время напоминания в формате HH:mm (локальное). */
  reminderTime: string;
  onboardingDone: boolean;
  updatedAt: string;
}

/** Профиль пользователя в Supabase (настройки, нужные серверу для push). */
export interface RemoteProfile {
  id: string;
  reminder_time: string;
  reminder_enabled: boolean;
  timezone: string;
  language: Language;
  theme: ThemeMode;
  updated_at: string;
}

export interface RemoteEntry {
  user_id: string;
  date: string;
  score: number;
  note: string;
  created_at: string;
  updated_at: string;
  deleted: boolean;
}

export type ImportMode = 'merge' | 'replace';
