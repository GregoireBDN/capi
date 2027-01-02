import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'
import {
  accountsTable,
  assistantWordsTable,
  bankConnectionAccountsTable,
  bankConnectionsTable,
  carsTable,
  captureCardsTable,
  categoriesTable,
  categorizationRulesTable,
  contactChargesTable,
  contactsTable,
  cryptoHoldingsTable,
  cryptoImportsTable,
  cryptoMovementsTable,
  announcedDividendsTable,
  cryptoWalletKeysTable,
  cryptoWalletTokensTable,
  dividendsTable,
  documentsTable,
  envelopesTable,
  fuelSharesTable,
  fuelTripsTable,
  fuelHabitsTable,
  fuelTripExtrasTable,
  fuelAwayMonthsTable,
  importProfilesTable,
  importsTable,
  payslipsTable,
  nativeDevicesTable,
  pushSubscriptionsTable,
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'

/** A private table a path names a row of (ADR 0009): its id and owner. */
export type OwnedTable = PgTable & { id: PgColumn; userId: PgColumn }

/**
 * Path parameters that are no row id: global reference data (an asset id,
 * an ISIN with its price day) and parts of a row named by its parent (a
 * month, a snapshot's date, a statement's day, a line of an import).
 */
const NOT_ROW_IDS = new Set([
  'assetId',
  'isin',
  'day',
  'month',
  'date',
  'asOf',
  'lineNumber',
  // An outside account's provider (#896), not a row.
  'provider',
  // A Google Drive file (#898), not a row: Drive itself keeps it to the user.
  'fileId',
])

/** Sub-resource ids, whatever the route. */
const BY_NAME: Record<string, OwnedTable> = {
  holdingId: cryptoHoldingsTable,
  keyId: cryptoWalletKeysTable,
  tokenId: cryptoWalletTokensTable,
  dividendId: dividendsTable,
  announcedId: announcedDividendsTable,
  categoryId: categoriesTable,
  transactionId: transactionsTable,
  connectedAccountId: bankConnectionAccountsTable,
}

/** `:id` by the route it is in, the most specific first. */
const ID_BY_ROUTE: [RegExp, OwnedTable][] = [
  [/^\/api\/accounts\//, accountsTable],
  [/^\/api\/categories\//, categoriesTable],
  [/^\/api\/categorization-rules\//, categorizationRulesTable],
  [/^\/api\/imports\//, importsTable],
  [/^\/api\/bank-connections\//, bankConnectionsTable],
  [/^\/api\/import-profiles\//, importProfilesTable],
  [/^\/api\/recurring\//, recurringItemsTable],
  [/^\/api\/transactions\//, transactionsTable],
  // A card the Apple Pay shortcut named (#1018).
  [/^\/api\/capture\/cards\//, captureCardsTable],
  // A captured line (#1017) is a transaction.
  [/^\/api\/capture\//, transactionsTable],
  [/^\/api\/contacts\//, contactsTable],
  [/^\/api\/contact-charges\//, contactChargesTable],
  [/^\/api\/receivables\/payments\//, receivablePaymentsTable],
  [/^\/api\/receivables\/advances\//, receivableAdvancesTable],
  [/^\/api\/receivables\//, receivablesTable],
  [/^\/api\/crypto-movements\//, cryptoMovementsTable],
  [/^\/api\/crypto-imports\//, cryptoImportsTable],
  [/^\/api\/envelopes\//, envelopesTable],
  [/^\/api\/fuel\/shares\//, fuelSharesTable],
  [/^\/api\/fuel\/cars\//, carsTable],
  [/^\/api\/fuel\/trips\//, fuelTripsTable],
  [/^\/api\/fuel\/habits\//, fuelHabitsTable],
  [/^\/api\/fuel\/extras\//, fuelTripExtrasTable],
  [/^\/api\/fuel\/away\//, fuelAwayMonthsTable],
  [/^\/api\/payslips\//, payslipsTable],
  // « La salle », once the user said what it is (#1712).
  [/^\/api\/assistant\/words\//, assistantWordsTable],
  [/^\/api\/documents\//, documentsTable],
  [/^\/api\/notifications\/devices\//, pushSubscriptionsTable],
  [/^\/api\/notifications\/native-devices\//, nativeDevicesTable],
]

/**
 * The table whose row a path parameter names (`/api/accounts/:id` →
 * `accounts`), `null` for one that names no row, `undefined` when nobody
 * said: `app.routes.spec.ts` fails on a new route whose ids are not here.
 */
export function ownedTableOf(
  route: string,
  param: string,
): OwnedTable | null | undefined {
  if (NOT_ROW_IDS.has(param)) return null
  if (param !== 'id') return BY_NAME[param]
  return ID_BY_ROUTE.find(([pattern]) => pattern.test(route))?.[1]
}
