import { supabase, VAPID_PUBLIC_KEY } from './supabase';
import { getSyncState } from './sync';

export type PushEnvironment = 'ok' | 'unsupported' | 'no-config';

export type PushResult = { ok: true } | { ok: false; error: string };

export function pushEnvironment(): PushEnvironment {
  if (typeof window === 'undefined') return 'unsupported';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'unsupported';
  }
  if (!supabase || !VAPID_PUBLIC_KEY) return 'no-config';
  return 'ok';
}

/** Ждём активный service worker (в dev-режиме PWA выключена — вернём null по таймауту). */
export async function getServiceWorkerRegistration(timeoutMs = 5000): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing?.active) return existing;
    const ready = navigator.serviceWorker.ready;
    return await Promise.race<ServiceWorkerRegistration | null>([
      ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) output[i] = rawData.charCodeAt(i);
  return output;
}

export async function hasActivePushSubscription(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    const registration = await getServiceWorkerRegistration(1200);
    if (!registration) return false;
    return Boolean(await registration.pushManager.getSubscription());
  } catch {
    return false;
  }
}

/** Подписка на Web Push для текущего пользователя (нужен вход и VAPID-ключ). */
export async function enablePush(): Promise<PushResult> {
  const env = pushEnvironment();
  if (env !== 'ok') return { ok: false, error: env };
  const user = getSyncState().user;
  if (!user) return { ok: false, error: 'need_login' };
  if (!supabase) return { ok: false, error: 'no-config' };

  try {
    let permission = Notification.permission;
    if (permission === 'default') permission = await Notification.requestPermission();
    if (permission !== 'granted') return { ok: false, error: 'denied' };

    const registration = await getServiceWorkerRegistration();
    if (!registration) return { ok: false, error: 'no_sw' };

    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as unknown as BufferSource,
      }));

    const json = subscription.toJSON();
    const keys = json.keys ?? {};
    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: user.id,
        endpoint: subscription.endpoint,
        p256dh: keys.p256dh ?? '',
        auth: keys.auth ?? '',
        user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 300) : '',
      },
      { onConflict: 'endpoint' },
    );
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function disablePush(): Promise<PushResult> {
  try {
    const registration = await getServiceWorkerRegistration(1500);
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) {
      if (supabase) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
      }
      await subscription.unsubscribe();
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
