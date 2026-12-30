import { eq } from 'drizzle-orm'
import {
  accountsTable,
  assistantWordsTable,
  categoriesTable,
  contactsTable,
  envelopesTable,
} from '#/database/schema'
import type { Executor } from '#/coverage'
import type { OwnWordKind } from './reading/own-words'

/** A word the user said the meaning of (#1712). */
export interface TaughtWord {
  readonly id: string
  /** As they typed it: « la salle ». */
  readonly word: string
  readonly kind: OwnWordKind
  /** The id of what it names; the name itself for a shop. */
  readonly thing: string
  readonly name: string
  /** What it names is put away: the word waits for it, and says nothing. */
  readonly archived: boolean
}

/** The column each kind is kept in. */
export const COLUMN_OF = {
  account: 'accountId',
  category: 'categoryId',
  envelope: 'envelopeId',
  person: 'contactId',
  shop: 'shop',
} as const satisfies Record<OwnWordKind, string>

/**
 * Every word of the user, in order: a handful of rows, read then compared
 * here, since both texts are under their key.
 */
export async function readOwnWords(db: Executor): Promise<TaughtWord[]> {
  const w = assistantWordsTable
  const named = {
    account: accountsTable,
    category: categoriesTable,
    envelope: envelopesTable,
    person: contactsTable,
  }
  const rows = await db
    .select({
      word: w,
      account: {
        name: named.account.name,
        archivedAt: named.account.archivedAt,
      },
      category: {
        name: named.category.name,
        archivedAt: named.category.archivedAt,
      },
      envelope: {
        name: named.envelope.name,
        archivedAt: named.envelope.archivedAt,
      },
      person: { name: named.person.name, archivedAt: named.person.archivedAt },
    })
    .from(w)
    .leftJoin(named.account, eq(named.account.id, w.accountId))
    .leftJoin(named.category, eq(named.category.id, w.categoryId))
    .leftJoin(named.envelope, eq(named.envelope.id, w.envelopeId))
    .leftJoin(named.person, eq(named.person.id, w.contactId))
  return rows
    .flatMap(
      ({ word: { id, word, shop, ...ids }, ...things }): TaughtWord[] => {
        if (shop !== null)
          return [
            {
              id,
              word,
              kind: 'shop',
              thing: shop,
              name: shop,
              archived: false,
            },
          ]
        return (['account', 'category', 'envelope', 'person'] as const).flatMap(
          (kind) => {
            const thing = ids[COLUMN_OF[kind]]
            const row = things[kind]
            if (!thing || !row) return []
            const archived = row.archivedAt !== null
            return [{ id, word, kind, thing, name: row.name, archived }]
          },
        )
      },
    )
    .sort((one, other) => one.word.localeCompare(other.word, 'fr'))
}
