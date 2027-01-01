import { v } from 'convex/values';
import { internalMutation, internalQuery, query } from './_generated/server';

const entryValidator = v.object({
  date: v.string(),
  score: v.number(),
  note: v.string(),
  createdAt: v.string(),
  updatedAt: v.string(),
  deleted: v.boolean(),
});

const profileValidator = v.object({
  reminder_time: v.string(),
  reminder_enabled: v.boolean(),
  timezone: v.string(),
  language: v.string(),
  theme: v.string(),
  updated_at: v.string(),
});

function cleanEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const getUserByEmail = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', cleanEmail(args.email)))
      .unique();
  },
});

export const createUser = internalMutation({
  args: { email: v.string(), passwordHash: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db.insert('users', {
      email: cleanEmail(args.email),
      passwordHash: args.passwordHash,
      createdAt: Date.now(),
    });
  },
});

export const createSession = internalMutation({
  args: {
    userId: v.id('users'),
    token: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert('sessions', {
      userId: args.userId,
      token: args.token,
      createdAt: Date.now(),
      expiresAt: args.expiresAt,
    });
  },
});

export const getSession = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    if (!args.token) return null;
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .unique();
    if (!session || session.expiresAt <= Date.now()) return null;
    const user = await ctx.db.get(session.userId);
    if (!user) return null;
    return { id: user._id, email: user.email };
  },
});

export const deleteSession = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .unique();
    if (session) await ctx.db.delete(session._id);
  },
});

function isoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidScore(score: number): boolean {
  return Number.isInteger(score) && score >= 1 && score <= 10;
}

/** Слияние записей на сервере: побеждает более поздний updatedAt, надгробия тоже учитываются. */
export const syncAll = internalMutation({
  args: {
    userId: v.id('users'),
    entries: v.array(entryValidator),
    profile: v.union(profileValidator, v.null()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('entries')
      .withIndex('by_user_date', (q) => q.eq('userId', args.userId))
      .collect();
    const byDate = new Map(existing.map((row) => [row.date, row]));

    for (const incoming of args.entries) {
      if (!isoDate(incoming.date) || !isValidScore(incoming.score)) continue;
      const note = incoming.note.slice(0, 2000);
      const updatedAt = incoming.updatedAt || new Date().toISOString();
      const createdAt = incoming.createdAt || updatedAt;
      const current = byDate.get(incoming.date);
      if (!current) {
        const id = await ctx.db.insert('entries', {
          userId: args.userId,
          date: incoming.date,
          score: incoming.score,
          note,
          createdAt,
          updatedAt,
          deleted: Boolean(incoming.deleted),
        });
        byDate.set(incoming.date, {
          _id: id,
          _creationTime: Date.now(),
          userId: args.userId,
          date: incoming.date,
          score: incoming.score,
          note,
          createdAt,
          updatedAt,
          deleted: Boolean(incoming.deleted),
        });
      } else if (updatedAt > current.updatedAt) {
        await ctx.db.patch(current._id, {
          score: incoming.score,
          note,
          createdAt,
          updatedAt,
          deleted: Boolean(incoming.deleted),
        });
      }
    }

    const entries = await ctx.db
      .query('entries')
      .withIndex('by_user_date', (q) => q.eq('userId', args.userId))
      .collect();

    let profile = await ctx.db
      .query('profiles')
      .withIndex('by_user', (q) => q.eq('userId', args.userId))
      .unique();

    if (args.profile) {
      const incoming = args.profile;
      if (!profile) {
        const id = await ctx.db.insert('profiles', {
          userId: args.userId,
          reminder_time: incoming.reminder_time,
          reminder_enabled: incoming.reminder_enabled,
          timezone: incoming.timezone,
          language: incoming.language,
          theme: incoming.theme,
          updated_at: incoming.updated_at,
        });
        profile = {
          _id: id,
          _creationTime: Date.now(),
          userId: args.userId,
          reminder_time: incoming.reminder_time,
          reminder_enabled: incoming.reminder_enabled,
          timezone: incoming.timezone,
          language: incoming.language,
          theme: incoming.theme,
          updated_at: incoming.updated_at,
        };
      } else if (incoming.updated_at > profile.updated_at) {
        await ctx.db.patch(profile._id, {
          reminder_time: incoming.reminder_time,
          reminder_enabled: incoming.reminder_enabled,
          timezone: incoming.timezone,
          language: incoming.language,
          theme: incoming.theme,
          updated_at: incoming.updated_at,
        });
        profile = { ...profile, ...incoming };
      }
    }

    const userId = args.userId;
    return {
      entries: entries.map((row) => ({
        user_id: userId,
        date: row.date,
        score: row.score,
        note: row.note,
        created_at: row.createdAt,
        updated_at: row.updatedAt,
        deleted: row.deleted,
      })),
      profile: profile
        ? {
            id: userId,
            reminder_time: profile.reminder_time,
            reminder_enabled: profile.reminder_enabled,
            timezone: profile.timezone,
            language: profile.language,
            theme: profile.theme,
            updated_at: profile.updated_at,
          }
        : null,
    };
  },
});

// Публичные алиасы не используются HTTP-роутером напрямую, но полезны для отладки.
export const ping = query({
  args: {},
  handler: async () => ({ ok: true, service: 'step11kk-mood' }),
});
