import { sql } from 'drizzle-orm'
import {
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  uuid,
} from 'drizzle-orm/pg-core'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { oauthGrantsTable } from '#/auth/oauth/oauth.schema'
import { coreColumns } from '#/database/schema/core.schema'
import { ownerColumn } from '#/database/schema/owner'

/** What an assistant's write touched (#1058): the page a tap opens. */
export const ASSISTANT_ACTION_SUBJECTS = [
  'transactions',
  'rules',
  'subscriptions',
  'accounts',
  'envelopes',
  'imports',
  'months',
  'budgets',
  'owed',
  'payslips',
  'documents',
  'savings',
] as const
export type AssistantActionSubject = (typeof ASSISTANT_ACTION_SUBJECTS)[number]

/** What it did to them: a closed list, so no free text can slip in. */
export const ASSISTANT_ACTION_VERBS = [
  'added',
  'changed',
  'categorized',
  'split',
  'confirmed',
  'detected',
  'valued',
  'topped_up',
  'attached',
  'previewed',
  'committed',
  'closed',
  'reviewed',
  'shared',
  'repaid',
  'forgiven',
  'filed',
] as const
export type AssistantActionVerb = (typeof ASSISTANT_ACTION_VERBS)[number]

/** At most this many ids kept per entry; `row_count` still says how many. */
export const ASSISTANT_ACTION_MAX_IDS = 500

/** An entry is kept twelve months (#1058), then pruned. */
export const ASSISTANT_ACTION_RETENTION_MONTHS = 12

export const assistantActionSubjectEnum = pgEnum(
  'assistant_action_subject',
  ASSISTANT_ACTION_SUBJECTS,
)
export const assistantActionVerbEnum = pgEnum(
  'assistant_action_verb',
  ASSISTANT_ACTION_VERBS,
)

/**
 * « Journal » of the Assistants page (#1058): one row per successful write
 * an assistant made through a token or a connected app, written in the same
 * transaction as the write (`AssistantJournalInterceptor`). Which access,
 * what kind of rows, how many and their ids, when. Never a label, an amount
 * or a note: every column is an id, a number, a date or a closed list.
 */
export const assistantActionsTable = pgTable(
  'assistant_actions',
  {
    ...coreColumns,
    userId: ownerColumn(),
    /** The personal access token (a key « Claude sur Mac »), or… */
    tokenId: uuid('token_id').references(() => personalAccessTokensTable.id, {
      onDelete: 'cascade',
    }),
    /** …the connected app (a claude.ai or ChatGPT connector). */
    grantId: uuid('grant_id').references(() => oauthGrantsTable.id, {
      onDelete: 'cascade',
    }),
    subject: assistantActionSubjectEnum('subject').notNull(),
    verb: assistantActionVerbEnum('verb').notNull(),
    /** How many rows the write touched (an import's new rows, …). */
    rowCount: integer('row_count').notNull(),
    /** The ids of the rows touched, of `subject`'s table (a tap opens them). */
    rowIds: uuid('row_ids')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    /** A month review's month (its first day), for `subject` `months`. */
    month: date('month', { mode: 'string' }),
  },
  (t) => [
    index('assistant_actions_user_id_created_at_index').on(
      t.userId,
      t.createdAt,
    ),
    // Exactly one access wrote it: a token or a connected app.
    check(
      'assistant_actions_one_access',
      sql`num_nonnulls(${t.tokenId}, ${t.grantId}) = 1`,
    ),
    check('assistant_actions_row_count', sql`${t.rowCount} >= 0`),
    check(
      'assistant_actions_row_ids_size',
      sql`cardinality(${t.rowIds}) <= ${sql.raw(String(ASSISTANT_ACTION_MAX_IDS))} and array_position(${t.rowIds}, null) is null`,
    ),
    // A month is its first day, and only a month review names one.
    check(
      'assistant_actions_month',
      sql`${t.month} is null or (extract(day from ${t.month}) = 1 and ${t.subject} = 'months')`,
    ),
  ],
)

export type AssistantAction = typeof assistantActionsTable.$inferSelect
