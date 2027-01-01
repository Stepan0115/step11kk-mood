import type { Density, Language, Settings, ThemeMode } from './types';

export const DEFAULT_REMINDER_TIME = '23:00';
export const REMINDER_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const APP_NAME = 'Step11kk Mood';
export const APP_VERSION = '1.0.0';

export const AUTHOR_NAME = 'Step11kk';
export const AUTHOR_HANDLE = '@Step11kk';
export const AUTHOR_URL = 'https://t.me/Step11kk';
/** Опубликованный сайт (PWA). */
export const SITE_URL = 'https://stepan0115.github.io/step11kk-mood/';
/** APK лежит рядом с сайтом: public/download/Step11kk-Mood.apk. */
export const ANDROID_APK_URL = './download/Step11kk-Mood.apk';
export const ANDROID_APK_FILENAME = 'Step11kk-Mood.apk';

export function isValidReminderTime(value: unknown): value is string {
  return typeof value === 'string' && REMINDER_TIME_RE.test(value);
}

export function isLanguage(value: unknown): value is Language {
  return value === 'ru' || value === 'en';
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function isDensity(value: unknown): value is Density {
  return value === 'comfy' || value === 'compact';
}

export function detectLanguage(): Language {
  if (typeof navigator !== 'undefined') {
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const raw of langs) {
      const code = (raw || '').toLowerCase();
      if (code.startsWith('ru') || code.startsWith('uk') || code.startsWith('be') || code.startsWith('kk')) {
        return 'ru';
      }
      if (code.startsWith('en')) return 'en';
    }
  }
  return 'ru';
}

export function createDefaultSettings(now: Date = new Date()): Settings {
  return {
    theme: 'system',
    density: 'comfy',
    language: detectLanguage(),
    reminderEnabled: true,
    reminderTime: DEFAULT_REMINDER_TIME,
    onboardingDone: false,
    updatedAt: now.toISOString(),
  };
}

/** Приводит произвольный объект (из БД, бэкапа или облака) к валидным настройкам. */
export function normalizeSettings(raw: unknown, base: Settings = createDefaultSettings()): Settings {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  return {
    theme: isThemeMode(src.theme) ? src.theme : base.theme,
    density: isDensity(src.density) ? src.density : base.density,
    language: isLanguage(src.language) ? src.language : base.language,
    reminderEnabled: typeof src.reminderEnabled === 'boolean' ? src.reminderEnabled : base.reminderEnabled,
    reminderTime: isValidReminderTime(src.reminderTime) ? src.reminderTime : base.reminderTime,
    onboardingDone: typeof src.onboardingDone === 'boolean' ? src.onboardingDone : base.onboardingDone,
    updatedAt: typeof src.updatedAt === 'string' && src.updatedAt ? src.updatedAt : base.updatedAt,
  };
}

export function localTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
