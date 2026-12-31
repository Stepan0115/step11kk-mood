import { Capacitor } from '@capacitor/core';
import { MoodNative } from './native';
import { getServiceWorkerRegistration } from './push';
import type { Language } from './types';

export type PermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export async function getNotificationPermission(): Promise<PermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const result = await MoodNative.getNotificationPermission();
      return result.granted ? 'granted' : 'denied';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<PermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const result = await MoodNative.requestNotificationPermission();
      return result.granted ? 'granted' : 'denied';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function testNotificationText(lang: Language): { title: string; body: string } {
  return {
    title: 'Step11kk Mood',
    body:
      lang === 'ru'
        ? 'Это тестовое уведомление. Напоминания работают.'
        : 'This is a test notification. Reminders are working.',
  };
}

/** Показывает тестовое уведомление (на APK — через нативный канал, на сайте — через SW). */
export async function showTestNotification(lang: Language): Promise<void> {
  const { title, body } = testNotificationText(lang);
  if (Capacitor.isNativePlatform()) {
    const result = await MoodNative.showTestNotification({ title, body });
    if (!result.shown) throw new Error('not_allowed');
    return;
  }
  const registration = await getServiceWorkerRegistration(1500);
  if (registration) {
    await registration.showNotification(title, {
      body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: 'mood-test',
    });
    return;
  }
  // На Android Chrome конструктор Notification запрещён — там нужен service worker.
  new Notification(title, { body, icon: './icons/icon-192.png', tag: 'mood-test' });
}
