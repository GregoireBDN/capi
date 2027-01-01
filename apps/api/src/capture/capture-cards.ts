import { BadRequestException } from '@nestjs/common'
import { and, eq, isNull } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import {
  accountsTable,
  captureCardsTable,
  transactionsTable,
} from '#/database/schema'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** A card name as compared: case, accents kept, spaces of every kind folded. */
export const cardKey = (name: string): string =>
  name
    .replace(/[\s\u00a0\u202f]+/g, ' ')
    .trim()
    .toLocaleLowerCase('fr-FR')

export interface KnownCard {
  id: string
  name: string
  accountId: string
}

/**
 * The cards the owner already placed (#1018), by their compared name. The
 * names are under the user's key: read, then compared here (a handful of
 * rows).
 */
export async function knownCards(tx: Tx | Db): Promise<Map<string, KnownCard>> {
  const c = captureCardsTable
  const rows = await tx
    .select({ id: c.id, name: c.name, accountId: c.accountId })
    .from(c)
  return new Map(rows.map((row) => [cardKey(row.name), row]))
}

/** An open account of the user's, or a 400. */
export async function checkCardAccount(tx: Tx, accountId: string) {
  const [account] = await tx
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(
      and(eq(accountsTable.id, accountId), isNull(accountsTable.archivedAt)),
    )
  if (!account) throw new BadRequestException('Unknown account')
}

/**
 * Places a card on an account (a new card, or one moved), then moves its
 * lines still waiting in « Paiements notés » there too: the bank row the
 * statement brings is on that account.
 */
export async function placeCard(
  tx: Tx,
  card: string,
  accountId: string,
): Promise<void> {
  await checkCardAccount(tx, accountId)
  const key = cardKey(card)
  const known = (await knownCards(tx)).get(key)
  if (known) {
    await tx
      .update(captureCardsTable)
      .set({ accountId })
      .where(eq(captureCardsTable.id, known.id))
  } else {
    await tx.insert(captureCardsTable).values({ name: card.trim(), accountId })
  }
  await moveWaitingLines(tx, key, accountId)
}

/** The lines of a card still waiting, onto `accountId`. */
async function moveWaitingLines(tx: Tx, key: string, accountId: string) {
  const t = transactionsTable
  const waiting = await tx
    .select({ id: t.id, card: t.captureCard, accountId: t.accountId })
    .from(t)
    .where(eq(t.toConfirm, true))
  for (const line of waiting) {
    if (line.card === null || cardKey(line.card) !== key) continue
    if (line.accountId === accountId) continue
    await tx.update(t).set({ accountId }).where(eq(t.id, line.id))
  }
}
