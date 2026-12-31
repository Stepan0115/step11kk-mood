import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { nextReminderDate, todayISO } from './dates';
import { db, loadSettings } from './db';
import { buildNativeSnapshot, MoodNative } from './native';
import { hasActivePushSubscription } from './push';
import { getActiveEntries } from './stats';
import { scheduleSyncSoon } from './sync';
import type { Entry, Settings } from './types';

const META_LIGHT = '#AEB5BF';
const META_DARK = '#161A1F';

let mediaQuery: MediaQueryList | null = null;
let mediaHandler: (() => void) | null = null;

function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function resolveTheme(theme: Settings['theme']): 'light' | 'dark' {
  if (theme === 'system') return systemPrefersDark() ? 'dark' : 'light';
  return theme;
}

/** Синхронизирует цвет значков системной строки состояния (Android). */
function applyNativeStatusBar(dark: boolean): void {
  if (!Capacitor.isNativePlatform()) return;
  // Style.Dark — светлые значки для тёмного фона, Style.Light — тёмные значки для светлого.
  void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
}

/** Применяет тему, плотность и язык к документу (и зеркалит в localStorage для pre-paint). */
export function applyAppearance(settings: Settings): void {
  const root = document.documentElement;
  const resolved = resolveTheme(settings.theme);
  root.setAttribute('data-theme', resolved);
  root.setAttribute('data-density', settings.density);
  root.setAttribute('lang', settings.language);
  try {
    localStorage.setItem('mood.theme', settings.theme);
    localStorage.setItem('mood.density', settings.density);
    localStorage.setItem('mood.lang', settings.language);
  } catch {
    /* приватный режим — не страшно */
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? META_DARK : META_LIGHT);
  applyNativeStatusBar(resolved === 'dark');

  // Следим за системной темой, пока выбрана «Системная».
  if (mediaQuery && mediaHandler) {
    mediaQuery.removeEventListener('change', mediaHandler);
    mediaQuery = null;
    mediaHandler = null;
  }
  if (settings.theme === 'system' && typeof window !== 'undefined') {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaHandler = () => {
      const next = resolveTheme('system');
      document.documentElement.setAttribute('data-theme', next);
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', next === 'dark' ? META_DARK : META_LIGHT);
      applyNativeStatusBar(next === 'dark');
    };
    mediaQuery.addEventListener('change', mediaHandler);
  }
}

// ---------- Нативный слой (APK): виджет + умные напоминания ----------

let lastSnapshot = '';
let nativeUnavailable = false;

function pushNativeSnapshot(settings: Settings, entries: Entry[]): void {
  if (!Capacitor.isNativePlatform() || nativeUnavailable) return;
  const snapshot = buildNativeSnapshot(settings, entries);
  if (snapshot === lastSnapshot) return;
  lastSnapshot = snapshot;
  MoodNative.setSnapshot({ snapshot }).catch(() => {
    // Плагин появится только в Android-сборке; в вебе и при ошибке просто не шлём снимок.
    lastSnapshot = '';
    nativeUnavailable = true;
  });
}

// ---------- Напоминания на сайте (пока вкладка открыта и push не включён) ----------

let webReminderTimer: ReturnType<typeof setTimeout> | null = null;
let webReminderGeneration = 0;

async function scheduleWebReminder(settings: Settings, entries: Entry[]): Promise<void> {
  const generation = (webReminderGeneration += 1);
  if (webReminderTimer) {
    clearTimeout(webReminderTimer);
    webReminderTimer = null;
  }
  if (Capacitor.isNativePlatform()) return;
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (!settings.reminderEnabled || Notification.permission !== 'granted') return;

  const pushActive = await hasActivePushSubscription();
  if (generation !== webReminderGeneration) return;
  // Если включён Web Push, напоминание пришлёт сервер — локальный таймер не нужен.
  if (pushActive) return;

  const today = todayISO();
  const filledToday = getActiveEntries(entries).some((entry) => entry.date === today);
  const next = nextReminderDate(settings.reminderTime, new Date(), filledToday);
  const delay = next.getTime() - Date.now();
  if (delay <= 0 || delay > 2 ** 31 - 1) return;

  webReminderTimer = setTimeout(() => {
    webReminderTimer = null;
    void fireWebReminder();
  }, delay);
}

async function fireWebReminder(): Promise<void> {
  const settings = await loadSettings();
  const entries = await db.entries.toArray();
  const today = todayISO();
  const filled = entries.some((entry) => entry.date === today && !entry.deleted);

  if (filled || !settings.reminderEnabled) {
    void scheduleWebReminder(settings, entries);
    return;
  }

  const title = 'Step11kk Mood';
  const body =
    settings.language === 'ru'
      ? 'Как прошёл день? Оцените его от 1 до 10.'
      : 'How was your day? Rate it from 1 to 10.';

  try {
    const registration = await navigator.serviceWorker?.getRegistration?.();
    if (registration) {
      await registration.showNotification(title, {
        body,
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        tag: 'mood-reminder',
        data: { url: './#/' },
      });
    } else {
      const notification = new Notification(title, {
        body,
        icon: './icons/icon-192.png',
        tag: 'mood-reminder',
      });
      notification.onclick = () => {
        window.focus();
        window.location.hash = '#/';
        notification.close();
      };
    }
  } catch {
    /* уведомление не показалось — попробуем в следующий раз */
  }
  void scheduleWebReminder(settings, await db.entries.toArray());
}

/** Единая точка входа: вызывается при каждом изменении настроек или записей. */
export function applyRuntime(settings: Settings, entries: Entry[]): void {
  applyAppearance(settings);
  pushNativeSnapshot(settings, entries);
  void scheduleWebReminder(settings, entries);
  scheduleSyncSoon();
}
