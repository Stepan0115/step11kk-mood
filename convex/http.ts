import { httpRouter } from 'convex/server';
import { httpAction } from './_generated/server';
import { internal } from './_generated/api';

const http = httpRouter();

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

async function readJson(request: Request): Promise<any> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

const preflight = httpAction(async () => new Response(null, { status: 204, headers: CORS_HEADERS }));

for (const path of ['/mood/signup', '/mood/signin', '/mood/signout', '/mood/session', '/mood/sync']) {
  http.route({ path, method: 'OPTIONS', handler: preflight });
}

http.route({
  path: '/mood/signup',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const body = await readJson(request);
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password) return json({ ok: false, error: 'invalid_email' }, 400);
    const result = await ctx.runAction(internal.moodAuth.signUp, { email, password });
    return json(result, result.ok ? 200 : 400);
  }),
});

http.route({
  path: '/mood/signin',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const body = await readJson(request);
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password) return json({ ok: false, error: 'bad_credentials' }, 400);
    const result = await ctx.runAction(internal.moodAuth.signIn, { email, password });
    return json(result, result.ok ? 200 : 400);
  }),
});

http.route({
  path: '/mood/signout',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const body = await readJson(request);
    const token = typeof body.token === 'string' ? body.token : '';
    if (token) await ctx.runMutation(internal.mood.deleteSession, { token });
    return json({ ok: true });
  }),
});

http.route({
  path: '/mood/session',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const token = url.searchParams.get('token') ?? '';
    const user = await ctx.runQuery(internal.mood.getSession, { token });
    if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
    return json({ ok: true, user });
  }),
});

function parseSyncBody(raw: any): {
  token: string;
  entries: Array<{
    date: string;
    score: number;
    note: string;
    createdAt: string;
    updatedAt: string;
    deleted: boolean;
  }>;
  profile: {
    reminder_time: string;
    reminder_enabled: boolean;
    timezone: string;
    language: string;
    theme: string;
    updated_at: string;
  } | null;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.token !== 'string' || !raw.token) return null;
  if (!Array.isArray(raw.entries)) return null;
  const entries: Array<{
    date: string;
    score: number;
    note: string;
    createdAt: string;
    updatedAt: string;
    deleted: boolean;
  }> = [];
  for (const entry of raw.entries.slice(0, 10000)) {
    if (!entry || typeof entry !== 'object') continue;
    if (typeof entry.date !== 'string' || typeof entry.score !== 'number') continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) continue;
    if (!Number.isFinite(entry.score) || entry.score < 1 || entry.score > 10) continue;
    const updatedAt = typeof entry.updatedAt === 'string' && entry.updatedAt ? entry.updatedAt : new Date().toISOString();
    entries.push({
      date: entry.date,
      score: Math.round(entry.score),
      note: typeof entry.note === 'string' ? entry.note.slice(0, 2000) : '',
      createdAt: typeof entry.createdAt === 'string' && entry.createdAt ? entry.createdAt : updatedAt,
      updatedAt,
      deleted: Boolean(entry.deleted),
    });
  }
  let profile = null;
  if (raw.profile && typeof raw.profile === 'object') {
    const p = raw.profile;
    if (
      typeof p.reminder_time === 'string' &&
      typeof p.reminder_enabled === 'boolean' &&
      typeof p.timezone === 'string' &&
      typeof p.language === 'string' &&
      typeof p.theme === 'string' &&
      typeof p.updated_at === 'string'
    ) {
      profile = {
        reminder_time: p.reminder_time,
        reminder_enabled: p.reminder_enabled,
        timezone: p.timezone,
        language: p.language,
        theme: p.theme,
        updated_at: p.updated_at,
      };
    }
  }
  return { token: raw.token, entries, profile };
}

http.route({
  path: '/mood/sync',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const raw = await readJson(request);
    const body = parseSyncBody(raw);
    if (!body) return json({ ok: false, error: 'bad_request' }, 400);
    const user = await ctx.runQuery(internal.mood.getSession, { token: body.token });
    if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
    const result = await ctx.runMutation(internal.mood.syncAll, {
      userId: user.id as any,
      entries: body.entries,
      profile: body.profile,
    });
    return json({ ok: true, ...result });
  }),
});

export default http;
