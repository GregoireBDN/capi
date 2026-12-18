import { index, pgTable, uuid } from 'drizzle-orm/pg-core'
import { accountsTable } from '#/accounts/accounts.schema'
import { coreColumns } from '#/database/schema/core.schema'
import { userText } from '#/database/schema/encrypted'
import { ownerColumn } from '#/database/schema/owner'

/** A card name as the phone gives it (« Visa Premier »). */
export const CAPTURE_CARD_NAME_MAX = 100

/**
 * Which account a card pays from (#1018): the Apple Pay shortcut names the
 * card, the first payment from a new name asks the owner, and every later
 * one lands on the account chosen. The name is under the user's key, so the
 * service compares names after reading them (one per card: a handful of
 * rows).
 */
export const captureCardsTable = pgTable(
  'capture_cards',
  {
    ...coreColumns,
    userId: ownerColumn(),
    name: userText('capture_cards', 'name', {
      maxLength: CAPTURE_CARD_NAME_MAX,
    }).notNull(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accountsTable.id, { onDelete: 'cascade' }),
  },
  (t) => [index().on(t.accountId)],
)
