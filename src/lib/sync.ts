import { useSyncExternalStore } from 'react';
import { backendGet, backendPost, isBackendConfigured } from './backend';
import { isValidISODate } from './dates';
import { db, loadSettings, putMergedEntries, saveSettings } from './db';
import { entriesDiffer, mergeEntries, remoteToEntry } from './merge';
import { isValidScore } from './score';
import { isLanguage, isThemeMode, isValidReminderTime, localTimezone } from './settings';
import type { Entry, RemoteEntry, RemoteProfile } from './types';

export interface SyncUser {
  id: string;
  email: string;
}

export interface SyncState {
  configured: boolean;
  user: SyncUser | null;
  status: 'idle' | 'syncing' | 'error' | 'offline';
  error: string | null;
  lastSyncedAt: string | null;
  authBusy: boolean;
}

type AuthResult = { ok: true } | { ok: false; error: string };
type SignUpResult = { ok: true; needsConfirmation: boolean } | { ok: false; error: string };

interface AuthResponse {
  ok: boolean;
  token?: string;
  user?: SyncUser;
  error?: string;
}

interface SyncResponse {
  ok: boolean;
  entries?: RemoteEntry[];
  profile?: RemoteProfile | null;
  error?: string;
}

const STORAGE_KEY = 'step11kk-mood-session';

let state: SyncState = {
  configured: isBackendConfigured,
  user: null,
  status: 'idle',
  error: null,
  lastSyncedAt: null,
  authBusy: false,
};

let sessionToken: string | null = null;

const listeners = new Set<() => void>();

function emit(patch: Partial<SyncState>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSyncState(): SyncState {
  return state;
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribe, getSyncState, getSyncState);
}

function persistSession(token: string | null, user: SyncUser | null): void {
  sessionToken = token;
  try {
    if (token && user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user }));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Приватный режим / запрет localStorage — сессия проживёт до перезапуска.
  }
}

function readStoredSession(): { token: string; user: SyncUser } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown; user?: { id?: unknown; email?: unknown } };
    if (
      typeof parsed.token === 'string' &&
      parsed.token &&
      typeof parsed.user?.id === 'string' &&
      typeof parsed.user?.email === 'string'
    ) {
      return { token: parsed.token, user: { id: parsed.user.id, email: parsed.user.email } };
    }
  } catch {
    // повреждённая запись — просто игнорируем
  }
  return null;
}

let initialized = false;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let syncingPromise: Promise<void> | null = null;

/** Вызывается один раз при старте приложения. */
export function initSync(): void {
  if (initialized || !isBackendConfigured) return;
  initialized = true;

  const stored = readStoredSession();
  if (stored) {
    sessionToken = stored.token;
    emit({ user: stored.user });
    void verifyStoredSession(stored.token);
  }

  window.addEventListener('online', () => {
    if (state.user) scheduleSyncSoon(400);
  });
  window.addEventListener('offline', () => {
    if (state.user) emit({ status: 'offline' });
  });
}

async function verifyStoredSession(token: string): Promise<void> {
  try {
    const response = await backendGet<{ ok: boolean; user?: SyncUser }>('/mood/session', { token });
    if (response.status === 401 || !response.data?.ok || !response.data.user) {
      if (sessionToken === token) {
        persistSession(null, null);
        emit({ user: null, status: 'idle', error: null, lastSyncedAt: null });
      }
      return;
    }
    if (sessionToken !== token) return;
    const user: SyncUser = { id: response.data.user.id, email: response.data.user.email };
    persistSession(token, user);
    emit({ user });
    await syncNow();
  } catch {
    // Нет сети — остаёмся с локальной сессией, синхронизация повторится позже.
    if (state.user) emit({ status: 'offline', error: null });
  }
}

/** Отложенная синхронизация после локальных изменений. */
export function scheduleSyncSoon(delay = 1500): void {
  if (!isBackendConfigured || !state.user) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void syncNow();
  }, delay);
}

export async function syncNow(): Promise<void> {
  if (!isBackendConfigured) return;
  const user = state.user;
  if (!user || !sessionToken) return;
  if (syncingPromise) return syncingPromise;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    emit({ status: 'offline', error: null });
    return;
  }
  syncingPromise = doSync(user, sessionToken).finally(() => {
    syncingPromise = null;
  });
  return syncingPromise;
}

function unavailableError(): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  return 'network';
}

async function doSync(user: SyncUser, token: string): Promise<void> {
  emit({ status: 'syncing', error: null });
  try {
    const localEntries = await db.entries.toArray();
    const localSettings = await loadSettings();

    const response = await backendPost<SyncResponse>('/mood/sync', {
      token,
      entries: localEntries.map((entry) => ({
        date: entry.date,
        score: entry.score,
        note: entry.note ?? '',
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
        deleted: Boolean(entry.deleted),
      })),
      profile: {
        reminder_time: localSettings.reminderTime,
        reminder_enabled: localSettings.reminderEnabled,
        timezone: localTimezone(),
        language: localSettings.language,
        theme: localSettings.theme,
        updated_at: localSettings.updatedAt,
      },
    });

    if (response.status === 401) {
      persistSession(null, null);
      emit({ user: null, status: 'idle', error: null, lastSyncedAt: null });
      return;
    }
    if (!response.data?.ok) {
      throw new Error(response.data?.error || `sync_failed_${response.status}`);
    }

    const remoteEntries: Entry[] = (response.data.entries ?? [])
      .map(remoteToEntry)
      .filter((entry) => isValidISODate(entry.date) && isValidScore(entry.score));
    const merged = mergeEntries(localEntries, remoteEntries);
    if (entriesDiffer(localEntries, merged)) {
      await putMergedEntries(merged);
    }

    const remoteProfile = response.data.profile ?? null;
    if (remoteProfile && remoteProfile.updated_at > localSettings.updatedAt) {
      await saveSettings({
        reminderTime: isValidReminderTime(remoteProfile.reminder_time)
          ? remoteProfile.reminder_time
          : localSettings.reminderTime,
        reminderEnabled:
          typeof remoteProfile.reminder_enabled === 'boolean'
            ? remoteProfile.reminder_enabled
            : localSettings.reminderEnabled,
        language: isLanguage(remoteProfile.language) ? remoteProfile.language : localSettings.language,
        theme: isThemeMode(remoteProfile.theme) ? remoteProfile.theme : localSettings.theme,
      });
    }

    if (state.user?.id === user.id) {
      emit({ status: 'idle', lastSyncedAt: new Date().toISOString(), error: null });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const offline =
      typeof navigator !== 'undefined' && navigator.onLine === false
        ? true
        : message === 'offline' || message === 'network';
    emit({ status: offline ? 'offline' : 'error', error: offline ? null : message });
  }
}

function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials') || m.includes('bad_credentials')) return 'bad_credentials';
  if (m.includes('already registered') || m.includes('already exists') || m.includes('email_taken')) {
    return 'email_taken';
  }
  if (m.includes('password should be at least') || m.includes('password is too short') || m.includes('password_short')) {
    return 'password_short';
  }
  if (m.includes('unable to validate email') || m.includes('invalid email') || m.includes('invalid_email')) {
    return 'invalid_email';
  }
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed') || m.includes('network')) {
    return 'offline';
  }
  return message;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  if (!isBackendConfigured) return { ok: false, error: 'not_configured' };
  emit({ authBusy: true });
  try {
    const response = await backendPost<AuthResponse>('/mood/signin', { email: email.trim(), password });
    if (!response.data?.ok || !response.data.token || !response.data.user) {
      return { ok: false, error: mapAuthError(response.data?.error || 'bad_credentials') };
    }
    const user: SyncUser = { id: response.data.user.id, email: response.data.user.email };
    persistSession(response.data.token, user);
    emit({ user });
    await syncNow();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapAuthError(err instanceof Error ? err.message : unavailableError()) };
  } finally {
    emit({ authBusy: false });
  }
}

export async function signUpWithEmail(email: string, password: string): Promise<SignUpResult> {
  if (!isBackendConfigured) return { ok: false, error: 'not_configured' };
  emit({ authBusy: true });
  try {
    const response = await backendPost<AuthResponse>('/mood/signup', { email: email.trim(), password });
    if (!response.data?.ok || !response.data.token || !response.data.user) {
      return { ok: false, error: mapAuthError(response.data?.error || 'signup_failed') };
    }
    const user: SyncUser = { id: response.data.user.id, email: response.data.user.email };
    persistSession(response.data.token, user);
    emit({ user });
    await syncNow();
    return { ok: true, needsConfirmation: false };
  } catch (err) {
    return { ok: false, error: mapAuthError(err instanceof Error ? err.message : unavailableError()) };
  } finally {
    emit({ authBusy: false });
  }
}

export async function signOutUser(): Promise<void> {
  if (!isBackendConfigured) return;
  emit({ authBusy: true });
  const token = sessionToken;
  try {
    if (token) {
      await backendPost('/mood/signout', { token }).catch(() => undefined);
    }
    persistSession(null, null);
    emit({ user: null, lastSyncedAt: null, status: 'idle', error: null });
  } finally {
    emit({ authBusy: false });
  }
}
