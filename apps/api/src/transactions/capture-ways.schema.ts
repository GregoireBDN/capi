import { sql } from 'drizzle-orm'
import { check, pgTable, unique } from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { ownerColumn } from '#/database/schema/owner'
import { captureSourceEnum } from './capture-columns'

/**
 * The ways of the phone that already noted a payment for a user (#1781):
 * one row the first time Capi receives one by Apple Pay, by Siri, from a
 * screenshot or from a photo. A captured line is deleted when its bank row
 * replaces it, so the line itself cannot say it; Réglages › Saisie
 * automatique ticks a way from these rows. Nothing of the payment is kept.
 */
export const captureWaysTable = pgTable(
  'capture_ways',
  {
    ...coreColumns,
    userId: ownerColumn(),
    source: captureSourceEnum('source').notNull(),
  },
  (t) => [
    unique().on(t.userId, t.source),
    // Only what the phone sends: Claude and the app's own entries are no way
    // to set up.
    check(
      'capture_ways_phone_source',
      sql`${t.source} IN ('apple_pay', 'dictation', 'screenshot', 'photo')`,
    ),
  ],
)
