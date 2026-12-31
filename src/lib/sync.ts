import { useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isValidISODate } from './dates';
import { db, loadSettings, putMergedEntries, saveSettings } from './db';
import { entriesDiffer, entriesToPush, mergeEntries, remoteToEntry } from './merge';
import { isValidScore } from './score';
import { isLanguage, isThemeMode, isValidReminderTime, localTimezone } from './settings';
import { isSupabaseConfigured, supabase } from './supabase';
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

let state: SyncState = {
  configured: isSupabaseConfigured,
  user: null,
  status: 'idle',
  error: null,
  lastSyncedAt: null,
  authBusy: false,
};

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

let initialized = false;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let syncingPromise: Promise<void> | null = null;

/** Вызывается один раз при старте приложения. */
export function initSync(): void {
  if (initialized || !supabase) return;
  initialized = true;

  supabase.auth
    .getSession()
    .then(({ data }) => {
      applySession(data.session);
    })
    .catch(() => undefined);

  supabase.auth.onAuthStateChange((event, session) => {
    // Откладываем вызовы Supabase наружу колбэка, чтобы избежать взаимной блокировки.
    setTimeout(() => {
      if (event === 'SIGNED_OUT') {
        emit({ user: null, lastSyncedAt: null, status: 'idle', error: null });
        return;
      }
      applySession(session);
    }, 0);
  });

  window.addEventListener('online', () => scheduleSyncSoon(400));
  window.addEventListener('offline', () => {
    if (state.user) emit({ status: 'offline' });
  });
}

function applySession(session: Session | null): void {
  const previousId = state.user?.id ?? null;
  const user: SyncUser | null = session?.user
    ? { id: session.user.id, email: session.user.email ?? '' }
    : null;
  emit({ user });
  if (user && previousId !== user.id) void syncNow();
}

/** Отложенная синхронизация после локальных изменений. */
export function scheduleSyncSoon(delay = 1500): void {
  if (!supabase || !state.user) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void syncNow();
  }, delay);
}

export async function syncNow(): Promise<void> {
  if (!supabase) return;
  const user = state.user;
  if (!user) return;
  if (syncingPromise) return syncingPromise;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    emit({ status: 'offline', error: null });
    return;
  }
  syncingPromise = doSync(user).finally(() => {
    syncingPromise = null;
  });
  return syncingPromise;
}

async function doSync(user: SyncUser): Promise<void> {
  if (!supabase) return;
  const client = supabase;
  emit({ status: 'syncing', error: null });
  try {
    const [entriesRes, profileRes] = await Promise.all([
      client
        .from('entries')
        .select('user_id,date,score,note,created_at,updated_at,deleted')
        .eq('user_id', user.id),
      client.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    ]);
    if (entriesRes.error) throw entriesRes.error;
    if (profileRes.error) throw profileRes.error;

    // 1. Записи: last write wins по updatedAt, надгробия тоже синхронизируются.
    const remoteEntries: Entry[] = ((entriesRes.data ?? []) as RemoteEntry[])
      .map(remoteToEntry)
      .filter((entry) => isValidISODate(entry.date) && isValidScore(entry.score));

    const localEntries = await db.entries.toArray();
    const merged = mergeEntries(localEntries, remoteEntries);

    const toPush = entriesToPush(localEntries, remoteEntries).map((entry) => ({
      user_id: user.id,
      date: entry.date,
      score: entry.score,
      note: entry.note ?? '',
      created_at: entry.createdAt,
      updated_at: entry.updatedAt,
      deleted: Boolean(entry.deleted),
    }));

    if (toPush.length) {
      const { error } = await client.from('entries').upsert(toPush, { onConflict: 'user_id,date' });
      if (error) throw error;
    }
    if (entriesDiffer(localEntries, merged)) {
      await putMergedEntries(merged);
    }

    // 2. Профиль (настройки, нужные серверу для push и второго устройства).
    const localSettings = await loadSettings();
    const remoteProfile = (profileRes.data as RemoteProfile | null) ?? null;
    const timezone = localTimezone();
    let profileApplied = false;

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
      profileApplied = true;
    }

    if (!profileApplied) {
      const outOfSync =
        !remoteProfile ||
        localSettings.updatedAt > remoteProfile.updated_at ||
        remoteProfile.reminder_time !== localSettings.reminderTime ||
        remoteProfile.reminder_enabled !== localSettings.reminderEnabled ||
        remoteProfile.timezone !== timezone ||
        remoteProfile.language !== localSettings.language ||
        remoteProfile.theme !== localSettings.theme;

      if (outOfSync) {
        const { error } = await client.from('profiles').upsert({
          id: user.id,
          reminder_time: localSettings.reminderTime,
          reminder_enabled: localSettings.reminderEnabled,
          timezone,
          language: localSettings.language,
          theme: localSettings.theme,
          updated_at: localSettings.updatedAt,
        });
        if (error) throw error;
      }
    }

    emit({ status: 'idle', lastSyncedAt: new Date().toISOString(), error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    emit({ status: offline ? 'offline' : 'error', error: offline ? null : message });
  }
}

function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'bad_credentials';
  if (m.includes('already registered') || m.includes('already exists')) return 'email_taken';
  if (m.includes('password should be at least') || m.includes('password is too short')) {
    return 'password_short';
  }
  if (m.includes('unable to validate email') || m.includes('invalid email')) return 'invalid_email';
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed')) {
    return 'offline';
  }
  return message;
}

function setUserFromSession(session: Session | null): SyncUser | null {
  return session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null;
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, error: 'not_configured' };
  emit({ authBusy: true });
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return { ok: false, error: mapAuthError(error.message) };
    const user = setUserFromSession(data.session);
    if (user) emit({ user });
    await syncNow();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: mapAuthError(err instanceof Error ? err.message : String(err)) };
  } finally {
    emit({ authBusy: false });
  }
}

export async function signUpWithEmail(email: string, password: string): Promise<SignUpResult> {
  if (!supabase) return { ok: false, error: 'not_configured' };
  emit({ authBusy: true });
  try {
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
    if (error) return { ok: false, error: mapAuthError(error.message) };
    const user = setUserFromSession(data.session);
    if (user) {
      emit({ user });
      await syncNow();
      return { ok: true, needsConfirmation: false };
    }
    return { ok: true, needsConfirmation: true };
  } catch (err) {
    return { ok: false, error: mapAuthError(err instanceof Error ? err.message : String(err)) };
  } finally {
    emit({ authBusy: false });
  }
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return;
  emit({ authBusy: true });
  try {
    await supabase.auth.signOut();
    emit({ user: null, lastSyncedAt: null, status: 'idle', error: null });
  } finally {
    emit({ authBusy: false });
  }
}
