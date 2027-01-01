import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  users: defineTable({
    email: v.string(),
    passwordHash: v.string(),
    createdAt: v.number(),
  }).index('by_email', ['email']),

  sessions: defineTable({
    token: v.string(),
    userId: v.id('users'),
    createdAt: v.number(),
    expiresAt: v.number(),
  })
    .index('by_token', ['token'])
    .index('by_user', ['userId']),

  entries: defineTable({
    userId: v.id('users'),
    date: v.string(),
    score: v.number(),
    note: v.string(),
    createdAt: v.string(),
    updatedAt: v.string(),
    deleted: v.boolean(),
  }).index('by_user_date', ['userId', 'date']),

  profiles: defineTable({
    userId: v.id('users'),
    reminder_time: v.string(),
    reminder_enabled: v.boolean(),
    timezone: v.string(),
    language: v.string(),
    theme: v.string(),
    updated_at: v.string(),
  }).index('by_user', ['userId']),
});
