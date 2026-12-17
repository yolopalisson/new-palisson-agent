import {
  pgTable, text, jsonb, timestamp, uuid, integer, boolean, index,
} from 'drizzle-orm/pg-core';

export const tokens = pgTable('tokens', {
  userId: text('user_id').primaryKey(),
  provider: text('provider').notNull().default('google'),
  accessTokenEnc: text('access_token_enc').notNull(),
  refreshTokenEnc: text('refresh_token_enc'),
  scope: text('scope').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const briefs = pgTable('briefs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  status: text('status').notNull().default('draft'),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ userIdx: index('briefs_user_idx').on(t.userId) }));

export const artifacts = pgTable('artifacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  briefId: uuid('brief_id').references(() => briefs.id, { onDelete: 'set null' }),
  type: text('type').notNull(),             // condensed_brief | recommendation | outreach | research
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  actionType: text('action_type'),          // e.g. 'send_email'
  requiresApproval: boolean('requires_approval').notNull().default(false),
  status: text('status').notNull().default('draft'), // draft | approved | sent | rejected
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ briefIdx: index('artifacts_brief_idx').on(t.briefId) }));

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id'),
  actor: text('actor').notNull(),           // 'user:palisson' | 'agent:brief'
  action: text('action').notNull(),
  targetType: text('target_type'),
  targetId: text('target_id'),
  inputHash: text('input_hash'),
  outputHash: text('output_hash'),
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ createdIdx: index('audit_created_idx').on(t.createdAt) }));

export const brandVoice = pgTable('brand_voice', {
  userId: text('user_id').primaryKey(),
  name: text('name').notNull().default('Palisson Tech & Media'),
  summary: text('summary').notNull(),
  attributes: jsonb('attributes').$type<string[]>().notNull().default([]),
  bannedPhrases: jsonb('banned_phrases').$type<string[]>().notNull().default([]),
  proofPoints: jsonb('proof_points').$type<string[]>().notNull().default([]),
  website: text('website'),
  defaultSignature: text('default_signature'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});