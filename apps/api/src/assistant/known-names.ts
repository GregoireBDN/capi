import { and, eq, isNull } from 'drizzle-orm'
import { foldForMatch } from '#/common/fold-for-match'
import { ownModuleIsOn } from '#/database/request-scope/module-switches'
import {
  accountsTable,
  carsTable,
  categoriesTable,
  contactsTable,
  envelopesTable,
  recurringItemsTable,
} from '#/database/schema'
import { recentMerchants } from '#/transactions'
import type { Executor } from '#/coverage'
import { readOwnWords } from './own-words'
import type { KnownNames } from './reading/details'
import { ownKey, type OwnWord } from './reading/own-words'

/** What comes back and was confirmed; an income coming back is none. */
async function readSubscriptions(db: Executor): Promise<string[]> {
  const items = await db
    .select({ name: recurringItemsTable.name })
    .from(recurringItemsTable)
    .where(
      and(
        eq(recurringItemsTable.status, 'confirmed'),
        eq(recurringItemsTable.direction, 'debit'),
      ),
    )
  return items.map(({ name }) => name)
}

/** The cars of « Voitures »; switched off, a car is only its fuel. */
async function readCars(db: Executor) {
  if (!(await ownModuleIsOn(db, 'fuel'))) return []
  return db.select({ id: carsTable.id, name: carsTable.name }).from(carsTable)
}

/** What a word can be taught to name: the shops paid, once each. */
export async function readShopsPaid(db: Executor): Promise<string[]> {
  const [subscriptions, paid] = await Promise.all([
    readSubscriptions(db),
    recentMerchants(db, { spentOnly: true }),
  ])
  const names = new Map<string, string>()
  for (const name of [...subscriptions, ...paid]) {
    const key = foldForMatch(name)
    // « 42 » is what is left of a label, not a shop.
    if (/[a-z]{2}/.test(key) && !names.has(key)) names.set(key, name)
  }
  return [...names.values()]
}

/** The names a question may say: the user's, never the archived ones. */
export async function readKnownNames(db: Executor): Promise<KnownNames> {
  const [
    categories,
    accounts,
    people,
    envelopes,
    cars,
    merchants,
    subscriptions,
    taught,
  ] = await Promise.all([
    db
      .select({
        id: categoriesTable.id,
        name: categoriesTable.name,
        slug: categoriesTable.slug,
        kind: categoriesTable.kind,
      })
      .from(categoriesTable)
      .where(isNull(categoriesTable.archivedAt)),
    db
      .select({
        id: accountsTable.id,
        name: accountsTable.name,
        type: accountsTable.type,
        institution: accountsTable.institution,
      })
      .from(accountsTable)
      .where(isNull(accountsTable.archivedAt)),
    db
      .select({ id: contactsTable.id, name: contactsTable.name })
      .from(contactsTable)
      .where(isNull(contactsTable.archivedAt)),
    db
      .select({ id: envelopesTable.id, name: envelopesTable.name })
      .from(envelopesTable)
      .where(isNull(envelopesTable.archivedAt)),
    readCars(db),
    recentMerchants(db),
    readSubscriptions(db),
    readOwnWords(db),
  ])
  return {
    categories,
    accounts,
    people,
    envelopes,
    cars,
    shops: [...subscriptions, ...merchants],
    subscriptions,
    // What is archived since is no more asked of.
    own: taught
      .filter(({ archived }) => !archived)
      .flatMap(({ word, kind, thing }): OwnWord[] => {
        const said = ownKey(word)
        return said ? [{ said, kind, thing }] : []
      }),
  }
}
