import { and, eq, inArray, like, or } from 'drizzle-orm'
import { MODULES, type ModuleId } from '@capi/shared/modules'
import { deleteAccountRows } from '#/accounts'
import type { DemoDb } from '#/database/demo/demo-context'
import {
  accountsTable,
  categorizationRulesTable,
  transactionsTable,
} from '#/database/schema'
import type { AccountType } from '#/database/schema/domain-enums'

/** What the demo calls the money sent to the accounts taken out. */
const SENT_TO = ['%VERS PEA%', '%VERS BINANCE%']
const SENT_INSTEAD = {
  rawLabel: 'VIR SEPA VERS EPARGNE',
  merchant: 'Vers Epargne',
}

const kindsOf = (closed: readonly ModuleId[]) =>
  closed.flatMap((id) => MODULES[id].accountTypes) as AccountType[]

const ofKinds = (owner: string, closed: readonly ModuleId[]) =>
  and(
    eq(accountsTable.userId, owner),
    inArray(accountsTable.type, kindsOf(closed)),
  )

/** Whether the example holds an account of a module closed to it. */
export async function holdsClosedKinds(
  tx: DemoDb,
  owner: string,
  closed: readonly ModuleId[],
): Promise<boolean> {
  if (closed.length === 0) return false
  const [held] = await tx
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(ofKinds(owner, closed))
    .limit(1)
  return !!held
}

/**
 * The example without the accounts of the modules closed to it
 * (`EARLY_MODULES`): hidden ones would still count in « Patrimoine », more
 * than its lines add up to. What was sent to them is money set aside.
 */
export async function takeOutClosedKinds(
  tx: Parameters<typeof deleteAccountRows>[0],
  owner: string,
  closed: readonly ModuleId[],
): Promise<void> {
  if (closed.length === 0) return
  const { rawLabel, userId } = transactionsTable
  await tx
    .update(transactionsTable)
    .set({ ...SENT_INSTEAD, counterpartAccountId: null })
    .where(
      and(
        eq(userId, owner),
        or(...SENT_TO.map((sent) => like(rawLabel, sent))),
      ),
    )
  await tx
    .delete(categorizationRulesTable)
    .where(
      and(
        eq(categorizationRulesTable.userId, owner),
        inArray(categorizationRulesTable.labelPattern, [
          'VERS PEA',
          'VERS BINANCE',
        ]),
      ),
    )
  const held = await tx
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(ofKinds(owner, closed))
  for (const { id } of held) await deleteAccountRows(tx, id)
}
