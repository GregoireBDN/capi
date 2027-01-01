import * as schema from '#/database/schema'
import { documentsTable } from '#/database/schema'
import { eq, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  accountsTable,
  categoriesTable,
  contactsTable,
  envelopeMovementsTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
export type Executor = Db | Tx

/** The account a transfer is linked to (#296). */
const counterpartAccounts = alias(accountsTable, 'counterpart_accounts')

/** The contact who paid an expense for the owner (#359). */
const paidByContacts = alias(contactsTable, 'paid_by_contacts')

/** Columns of a transaction as the API returns it (account name, category). */
const transactionColumns = {
  id: transactionsTable.id,
  accountId: transactionsTable.accountId,
  accountName: accountsTable.name,
  paidByContactId: transactionsTable.paidByContactId,
  paidByContactName: paidByContacts.name,
  importId: transactionsTable.importId,
  bookingDate: transactionsTable.bookingDate,
  valueDate: transactionsTable.valueDate,
  amountCents: transactionsTable.amountCents,
  rawLabel: transactionsTable.rawLabel,
  merchant: transactionsTable.merchant,
  kind: transactionsTable.kind,
  counterpartAccountId: transactionsTable.counterpartAccountId,
  counterpartAccountName: counterpartAccounts.name,
  categoryId: transactionsTable.categoryId,
  categoryKey: categoriesTable.id,
  categorySlug: categoriesTable.slug,
  categoryName: categoriesTable.name,
  categoryColor: categoriesTable.color,
  categoryIcon: categoriesTable.icon,
  categoryKind: categoriesTable.kind,
  ruleId: transactionsTable.ruleId,
  needsReview: transactionsTable.needsReview,
  isOneOff: transactionsTable.isOneOff,
  sharingByHand: transactionsTable.sharingByHand,
  note: transactionsTable.note,
  manual: transactionsTable.manual,
  expectedRecurringItemId: transactionsTable.expectedRecurringItemId,
  seriesItemId: transactionsTable.seriesItemId,
  expectedOn: transactionsTable.expectedOn,
  prepaidItemId: transactionsTable.prepaidItemId,
  prepaidTermMonths: sql<
    number | null
  >`(select ${recurringItemsTable.termMonths} from ${recurringItemsTable} where ${recurringItemsTable.id} = ${transactionsTable.prepaidItemId})`,
  // The envelope that paid it or carried its money (#430, ADR 0008), and
  // how much: the larger leg of a transfer, the expense's `spend` row.
  envelopeId: sql<
    string | null
  >`(select ${envelopeMovementsTable.envelopeId} from ${envelopeMovementsTable} where ${envelopeMovementsTable.transactionId} = ${transactionsTable.id} and ${envelopeMovementsTable.reason} in ('spend', 'transfer') limit 1)`,
  envelopeAmountCents: sql<
    number | null
  >`(select max(abs(${envelopeMovementsTable.amountCents})) from ${envelopeMovementsTable} where ${envelopeMovementsTable.transactionId} = ${transactionsTable.id} and ${envelopeMovementsTable.reason} in ('spend', 'transfer'))`.mapWith(
    (value: string | number | null) => (value === null ? null : Number(value)),
  ),
  // Its receipt in the vault (#889): the link is in clear, the file is not.
  receiptId: sql<
    string | null
  >`(select ${documentsTable.id} from ${documentsTable} where ${documentsTable.transactionId} = ${transactionsTable.id})`,
  originalAmountCents: transactionsTable.originalAmountCents,
  originalBookingDate: transactionsTable.originalBookingDate,
  createdAt: transactionsTable.createdAt,
  updatedAt: transactionsTable.updatedAt,
}

export function selectTransactions(executor: Executor) {
  return executor
    .select(transactionColumns)
    .from(transactionsTable)
    .leftJoin(accountsTable, eq(accountsTable.id, transactionsTable.accountId))
    .leftJoin(
      paidByContacts,
      eq(paidByContacts.id, transactionsTable.paidByContactId),
    )
    .leftJoin(
      categoriesTable,
      eq(categoriesTable.id, transactionsTable.categoryId),
    )
    .leftJoin(
      counterpartAccounts,
      eq(counterpartAccounts.id, transactionsTable.counterpartAccountId),
    )
}
