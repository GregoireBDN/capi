import type { RecurringSharesApplier } from './recurring-extensions'
import { and, eq, inArray, isNotNull, isNull, type SQL, sql } from 'drizzle-orm'
import { dayOfMonth, maxDate } from '#/common/calendar'
import { currentTextKeys } from '#/common/encryption/user-text'
import {
  accountsTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { claimBankRows } from './claim-rows'
import { nextExpectedDate } from './detect.rules'
import { dueExpectedCharges } from './expected-charges'
import type { BaseItemDto } from './item-dto'
import { applyCredit } from './plan'
import { readItems, readStoredItems } from './recurring-items'
import type { Executor } from './series-transactions'

/**
 * Creating the expected charges due (#661), see
 * `RecurringService.createExpectedCharges`. Never logs labels or amounts.
 */

/** An item's state as stored, for the charges it still owes. */
interface ExpectingRow {
  id: string
  expectedThrough: string | null
  createsExpected: boolean
}

/** The label and merchant an expected charge takes. */
type ChargeText = { rawLabel: string | SQL; merchant: string | SQL }

/** One charge due, and its day. */
interface DueCharge {
  on: string
  cents: number
}

/** The confirmed items on an open account that create their charges (debits, and credits since #967). */
async function expectingRows(tx: Executor): Promise<ExpectingRow[]> {
  const stored = await tx
    .select({
      id: recurringItemsTable.id,
      expectedThrough: recurringItemsTable.expectedThrough,
      createsExpected: recurringItemsTable.createsExpected,
      archived: isNotNull(accountsTable.archivedAt),
    })
    .from(recurringItemsTable)
    .innerJoin(
      accountsTable,
      eq(accountsTable.id, recurringItemsTable.accountId),
    )
    .where(
      and(
        eq(recurringItemsTable.status, 'confirmed'),
        eq(recurringItemsTable.createsExpected, true),
        isNull(recurringItemsTable.termMonths),
      ),
    )
  return stored.filter((row) => !row.archived)
}

/**
 * The copies of the items' names a job writes from (#839): the request
 * that wrote a name left them under the key, for the label and merchant.
 */
async function nameCopies(
  tx: Executor,
  which: SQL,
): Promise<Map<string, { rawLabel: string | null; merchant: string | null }>> {
  const copies = await tx
    .select({
      id: recurringItemsTable.id,
      rawLabel: recurringItemsTable.expectedRawLabel,
      merchant: recurringItemsTable.expectedMerchant,
    })
    .from(recurringItemsTable)
    .where(which)
  return new Map(copies.map((copy) => [copy.id, copy]))
}

/**
 * The charges of `due` at `price`, lowered by the credit left (#914): a
 * charge it covers whole is not created, the plan's first charge moves
 * past it (`coveredThrough`).
 */
function spendCredit(
  price: number,
  creditCents: number,
  due: readonly string[],
): { charges: DueCharge[]; creditLeft: number; coveredThrough: string | null } {
  let credit = creditCents
  let coveredThrough: string | null = null
  const charges: DueCharge[] = []
  for (const on of due) {
    const { chargedCents, creditLeftCents } = applyCredit(price, credit)
    credit = creditLeftCents
    if (chargedCents === 0) coveredThrough = on
    else charges.push({ on, cents: chargedCents })
  }
  return { charges, creditLeft: credit, coveredThrough }
}

/** What one item's run needs. */
interface ItemRun {
  item: BaseItemDto
  row: ExpectingRow
  text: ChargeText
  today: string
  dedupeHash: () => string
}

/** Each item read with its stored state. */
function paired(items: readonly BaseItemDto[], open: readonly ExpectingRow[]) {
  const byId = new Map(open.map((row) => [row.id, row]))
  return items.map((item) => ({ item, ...byId.get(item.id)! }))
}

/** Creates one item's charges due, moves it on; how many were created. */
async function chargeItem(tx: Executor, run: ItemRun): Promise<number> {
  const { item, row, text, today } = run
  const due = dueExpectedCharges(
    {
      ...item,
      createsExpected: row.createsExpected,
      expectedThrough: row.expectedThrough,
    },
    today,
  )
  if (due.length === 0) return 0
  // The owner's amount when set (#767), else the latest charge.
  const price = item.amountOverrideCents ?? item.latestAmountCents
  const spent = spendCredit(price, item.creditCents ?? 0, due)
  // An income (#967) is created as a credit, filed like its item.
  const income = item.direction === 'credit'
  const inserted =
    spent.charges.length === 0
      ? []
      : await tx
          .insert(transactionsTable)
          .values(
            spent.charges.map(({ on, cents }) => ({
              accountId: item.accountId,
              bookingDate: on,
              amountCents: income ? cents : -cents,
              ...text,
              kind: income ? ('income' as const) : ('expense' as const),
              categoryId: item.categoryId,
              needsReview: item.categoryId === null,
              manual: true,
              dedupeHash: run.dedupeHash(),
              expectedRecurringItemId: item.id,
              expectedOn: on,
            })),
          )
          .onConflictDoNothing()
          .returning({ id: transactionsTable.id })
  const next =
    spent.coveredThrough === null
      ? null
      : nextExpectedDate(
          spent.coveredThrough,
          item.cadence,
          dayOfMonth(item.startsOn ?? spent.coveredThrough),
        )
  await tx
    .update(recurringItemsTable)
    .set({
      expectedThrough: due.reduce(
        (latest, on) => maxDate(latest, on),
        row.expectedThrough ?? due[0],
      ),
      ...(item.creditCents !== null
        ? { creditCents: spent.creditLeft > 0 ? spent.creditLeft : null }
        : {}),
      ...(next !== null ? { startsOn: next, nextExpectedDate: next } : {}),
    })
    .where(eq(recurringItemsTable.id, item.id))
  return inserted.length
}

/**
 * Creates the expected charges due as of `today`, in `tx`; how many were
 * created. `dedupeHash` names a manual row (`manualDedupeHash`).
 */
export async function createDueCharges(
  tx: Executor,
  {
    today,
    dedupeHash,
    applyShares,
  }: {
    today: string
    dedupeHash: () => string
    applyShares: RecurringSharesApplier
  },
): Promise<number> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('recurring_expected_charges'))`,
  )
  let open = await expectingRows(tx)
  if (open.length === 0) return 0
  const which = inArray(
    recurringItemsTable.id,
    open.map((row) => row.id),
  )
  // A job reads no label of a moved user (#749): the series are not
  // grouped again, the item's stats from the last detection stand. Nor its
  // names (#839): it writes from their copies.
  const keys = currentTextKeys()
  const job = !!keys?.job && keys.encrypted
  let items: BaseItemDto[] = job
    ? await readStoredItems(tx, which, today)
    : await readItems(tx, which, today)
  // A bank row that came first is the charge: it joins the series instead
  // (a job that reads no label leaves it to the next request's run).
  const claimed = job ? 0 : await claimBankRows(tx, paired(items, open), today)
  if (claimed > 0) {
    open = await expectingRows(tx)
    items = await readItems(tx, which, today)
  }
  const byId = new Map(open.map((row) => [row.id, row]))
  const copies = job ? await nameCopies(tx, which) : null
  let created = 0
  for (const item of items) {
    const copy = copies?.get(item.id)
    if (copies && !(copy?.rawLabel && copy.merchant)) continue
    const text: ChargeText = copy
      ? {
          rawLabel: sql`${copy.rawLabel}::text`,
          merchant: sql`${copy.merchant}::text`,
        }
      : { rawLabel: item.name, merchant: item.name }
    const row = byId.get(item.id)!
    created += await chargeItem(tx, { item, row, text, today, dedupeHash })
  }
  // Shared items' occurrences get their share at once (#967), also from
  // the nightly job: a shared income shows its part the day it is expected.
  if (created + claimed > 0) await applyShares(tx)
  return created
}
