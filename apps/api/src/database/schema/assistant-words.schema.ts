import { sql } from 'drizzle-orm'
import {
  char,
  check,
  index,
  pgTable,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { accountsTable } from '#/accounts/accounts.schema'
import { categoriesTable } from '#/categories/categories.schema'
import { coreColumns } from '#/database/schema/core.schema'
import { userText } from '#/database/schema/encrypted'
import { ownerColumn } from '#/database/schema/owner'
import { envelopesTable } from '#/envelopes/envelopes.schema'
import { contactsTable } from '#/owed/contacts.schema'

/** « La salle », « mamie »: a word or a few, never a sentence. */
export const OWN_WORD_MAX = 60
/** A shop is named by its merchant, as long as one can be. */
export const OWN_WORD_SHOP_MAX = 255

/**
 * The user's own words (#1712): what « la salle » names when they ask the
 * assistant something. Written only when they say it themselves, never from
 * a question; nothing else of the question is kept. Both texts are under
 * the user's key, and never logged.
 */
export const assistantWordsTable = pgTable(
  'assistant_words',
  {
    ...coreColumns,
    userId: ownerColumn(),
    /** As they typed it: « la salle ». */
    word: userText('assistant_words', 'word', {
      userIndex: 'word_index',
      maxLength: OWN_WORD_MAX,
    }).notNull(),
    /**
     * Keyed hash of the lowercased word under the user's key: a word names
     * one thing. Null while the word is clear.
     */
    wordIndex: char('word_index', { length: 64 }),
    // What it names: one of these five.
    accountId: uuid('account_id').references(() => accountsTable.id, {
      onDelete: 'cascade',
    }),
    categoryId: uuid('category_id').references(() => categoriesTable.id, {
      onDelete: 'cascade',
    }),
    contactId: uuid('contact_id').references(() => contactsTable.id, {
      onDelete: 'cascade',
    }),
    envelopeId: uuid('envelope_id').references(() => envelopesTable.id, {
      onDelete: 'cascade',
    }),
    /** A shop has no row of its own: its merchant's name. */
    shop: userText('assistant_words', 'shop', { maxLength: OWN_WORD_SHOP_MAX }),
  },
  (t) => [
    uniqueIndex('assistant_words_word_unique').on(
      t.userId,
      sql`coalesce(${t.wordIndex}, lower(${t.word}))`,
    ),
    index().on(t.accountId),
    index().on(t.categoryId),
    index().on(t.contactId),
    index().on(t.envelopeId),
    check(
      'assistant_words_names_one_thing',
      sql`num_nonnulls(${t.accountId}, ${t.categoryId}, ${t.contactId}, ${t.envelopeId}, ${t.shop}) = 1`,
    ),
  ],
)
