'use node';

import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { v } from 'convex/values';
import { action } from './_generated/server';
import { internal } from './_generated/api';

const SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000;

type AuthOk = { ok: true; token: string; user: { id: string; email: string } };
type AuthErr = { ok: false; error: string };

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function validateEmail(email: string): boolean {
  return /^\S+@\S+\.\S+$/.test(email);
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

function newToken(): string {
  return randomBytes(32).toString('hex');
}

async function issueSession(ctx: any, userId: any, email: string): Promise<AuthOk> {
  const token = newToken();
  await ctx.runMutation(internal.mood.createSession, {
    userId,
    token,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return { ok: true, token, user: { id: userId, email } };
}

export const signUp = action({
  args: { email: v.string(), password: v.string() },
  handler: async (ctx, args): Promise<AuthOk | AuthErr> => {
    const email = normalizeEmail(args.email);
    if (!validateEmail(email)) return { ok: false, error: 'invalid_email' };
    if (args.password.length < 6) return { ok: false, error: 'password_short' };

    const existing = await ctx.runQuery(internal.mood.getUserByEmail, { email });
    if (existing) return { ok: false, error: 'email_taken' };

    const userId = await ctx.runMutation(internal.mood.createUser, {
      email,
      passwordHash: hashPassword(args.password),
    });
    return await issueSession(ctx, userId, email);
  },
});

export const signIn = action({
  args: { email: v.string(), password: v.string() },
  handler: async (ctx, args): Promise<AuthOk | AuthErr> => {
    const email = normalizeEmail(args.email);
    if (!validateEmail(email)) return { ok: false, error: 'invalid_email' };
    if (args.password.length < 6) return { ok: false, error: 'password_short' };

    const user = await ctx.runQuery(internal.mood.getUserByEmail, { email });
    if (!user || !verifyPassword(args.password, user.passwordHash)) {
      return { ok: false, error: 'bad_credentials' };
    }
    return await issueSession(ctx, user._id, user.email);
  },
});
