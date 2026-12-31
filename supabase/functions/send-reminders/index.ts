// ============================================================================
// Step11kk Mood — Edge Function «send-reminders»
// Запускается по расписанию pg_cron (каждые 5 минут) или вручную.
// Находит пользователей, у которых наступило локальное время напоминания,
// проверяет, что день ещё не заполнен и напоминание сегодня не отправлялось,
// и рассылает Web Push через VAPID. Устаревшие подписки (404/410) удаляет.
//
// Секреты функции (supabase secrets set ...):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:... или https://...)
// SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY доступны автоматически.
// ============================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
// @ts-ignore — у npm-пакета web-push нет встроенных типов для Deno.
import webpush from 'npm:web-push@3.6.7';

const WINDOW_MINUTES = 20;
const TTL_SECONDS = 3600;

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@step11kk.mood';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

interface ProfileRow {
  id: string;
  reminder_time: string;
  timezone: string;
  language: string;
}

interface SubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

/** Локальные дата (YYYY-MM-DD) и время (минуты от полуночи) в часовом поясе пользователя. */
function localDateTime(timeZone: string, now: Date): { date: string; minutes: number } {
  let zone = timeZone || 'UTC';
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone }).format(now);
  } catch {
    zone = 'UTC';
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) map[part.type] = part.value;
  const hour = Number(map.hour ?? '0');
  const minute = Number(map.minute ?? '0');
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    minutes: hour * 60 + minute,
  };
}

function parseReminderMinutes(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? '');
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function reminderText(language: string): { title: string; body: string } {
  if (language === 'en') {
    return {
      title: 'Step11kk Mood',
      body: 'How was your day? Rate it from 1 to 10.',
    };
  }
  return {
    title: 'Step11kk Mood',
    body: 'Как прошёл день? Оцените его от 1 до 10.',
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST' && req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return json({ error: 'supabase_not_configured' }, 500);
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return json({ error: 'vapid_not_configured' }, 500);

  // GET — быстрая проверка работоспособности (без рассылки).
  if (req.method === 'GET') return json({ ok: true, service: 'send-reminders' });

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const now = new Date();
  const result = { checked: 0, due: 0, sent: 0, removed: 0, errors: [] as string[] };

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, reminder_time, timezone, language')
    .eq('reminder_enabled', true);

  if (profilesError) {
    return json({ error: 'profiles_query_failed', message: profilesError.message }, 500);
  }

  for (const profile of (profiles ?? []) as ProfileRow[]) {
    result.checked += 1;

    const target = parseReminderMinutes(profile.reminder_time);
    if (target === null) continue;
    const local = localDateTime(profile.timezone, now);
    const delta = local.minutes - target;
    // Попадание в окно [время напоминания; +20 минут). Защищает от пропуска при задержке cron.
    if (delta < 0 || delta >= WINDOW_MINUTES) continue;
    result.due += 1;

    const [entryRes, logRes, subsRes] = await Promise.all([
      supabase
        .from('entries')
        .select('date')
        .eq('user_id', profile.id)
        .eq('date', local.date)
        .eq('deleted', false)
        .limit(1)
        .maybeSingle(),
      supabase
        .from('push_log')
        .select('user_id')
        .eq('user_id', profile.id)
        .eq('local_date', local.date)
        .limit(1)
        .maybeSingle(),
      supabase
        .from('push_subscriptions')
        .select('endpoint, p256dh, auth')
        .eq('user_id', profile.id),
    ]);

    if (entryRes.error) {
      result.errors.push(`entry:${profile.id}:${entryRes.error.message}`);
      continue;
    }
    if (logRes.error) {
      result.errors.push(`log:${profile.id}:${logRes.error.message}`);
      continue;
    }
    if (subsRes.error) {
      result.errors.push(`subs:${profile.id}:${subsRes.error.message}`);
      continue;
    }

    // День уже заполнен или напоминание сегодня уже отправляли — пропускаем.
    if (entryRes.data) continue;
    if (logRes.data) continue;

    const subscriptions = (subsRes.data ?? []) as SubscriptionRow[];
    if (subscriptions.length === 0) continue;

    const { title, body } = reminderText(profile.language);
    const payload = JSON.stringify({ title, body, url: './#/', tag: 'mood-reminder' });

    let delivered = 0;
    const staleEndpoints: string[] = [];

    for (const sub of subscriptions) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
          { TTL: TTL_SECONDS, urgency: 'high', timeout: 10000 },
        );
        delivered += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          staleEndpoints.push(sub.endpoint);
        } else {
          result.errors.push(`push:${profile.id}:${statusCode ?? 'network'}`);
        }
      }
    }

    if (staleEndpoints.length > 0) {
      const { error: deleteError } = await supabase
        .from('push_subscriptions')
        .delete()
        .in('endpoint', staleEndpoints);
      if (deleteError) result.errors.push(`cleanup:${profile.id}:${deleteError.message}`);
      else result.removed += staleEndpoints.length;
    }

    if (delivered > 0) {
      const { error: logError } = await supabase
        .from('push_log')
        .upsert(
          { user_id: profile.id, local_date: local.date, sent_at: new Date().toISOString() },
          { onConflict: 'user_id,local_date' },
        );
      if (logError) result.errors.push(`log_write:${profile.id}:${logError.message}`);
      else result.sent += 1;
    }
  }

  return json({ ok: true, ...result });
});
