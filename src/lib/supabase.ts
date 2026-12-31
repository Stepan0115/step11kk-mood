import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = import.meta.env;

export const SUPABASE_URL = (env.VITE_SUPABASE_URL ?? '').trim();
export const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY ?? '').trim();
export const VAPID_PUBLIC_KEY = (env.VITE_VAPID_PUBLIC_KEY ?? '').trim();

/** Синхронизация включается, только если в .env.local заданы URL и anon key проекта Supabase. */
export const isSupabaseConfigured = /^https?:\/\//.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'step11kk-mood-auth',
      },
    })
  : null;
