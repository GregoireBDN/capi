import { anotherAccountName, kindTakesStatement } from '@capi/shared/welcome'
import { moduleOfAccountType } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { isEmptyBankAccount } from '@capi/shared/welcome-worth'
import type { QueryClient } from '@tanstack/react-query'
import { modulesControllerSwitch } from '#/api'
import {
  afterAccountsChanged,
  createAccount,
  saveSnapshot,
  updateAccount,
} from '#/components/account-core'
import { afterHoldingsChanged, saveHolding } from '#/components/crypto'
import { currentDay } from '@capi/shared/calendar'
import { previousDay } from '@capi/shared/days'
import { accountsQuery, isImportedAccount } from '#/lib/queries'

/**
 * The account a statement goes to: one of its kind made for a statement
 * then dropped, still empty, else a new one. `bank`: the one chosen in « Ta
 * banque ? », a checking account only.
 */
export async function statementAccountId(
  queryClient: QueryClient,
  kind: WelcomeAccountKind,
  bank?: string,
) {
  const accounts = await queryClient.fetchQuery(accountsQuery)
  const empty = accounts.find(
    (account) =>
      account.type === kind &&
      isImportedAccount(account) &&
      isEmptyBankAccount(account),
  )
  if (!empty) return (await bankAccount(queryClient, { kind, bank })).id
  if ((empty.institution ?? undefined) !== bank) {
    await updateAccount(empty.id, { institution: bank ?? null })
  }
  return empty.id
}

/** A bank account of its own, named by its kind (« Compte courant 2 »). */
export async function bankAccount(
  queryClient: QueryClient,
  {
    kind,
    bank,
    balanceCents,
  }: { kind: WelcomeAccountKind; bank?: string; balanceCents?: number },
) {
  return makeAccount(queryClient, {
    name: await nextNameOf(queryClient, kind),
    type: kind,
    ...(bank ? { institution: bank } : {}),
    balanceCents,
  })
}

/** The module an account of that kind belongs to, on: its routes need it. */
async function moduleOnFor(kind: WelcomeAccountKind) {
  const module = moduleOfAccountType(kind)
  if (module) await switchOn(module)
}

/** A module of the welcome switched on at once. */
export async function switchOn(module: ModuleId) {
  await modulesControllerSwitch({
    body: { id: module, enabled: true },
    throwOnError: true,
  })
}

async function nextNameOf(queryClient: QueryClient, kind: WelcomeAccountKind) {
  const accounts = await queryClient.fetchQuery(accountsQuery)
  return anotherAccountName(
    kind,
    accounts.map((account) => account.name),
  )
}

/**
 * Another account of the user, from a line of « Tu as »: always a new one,
 * named by its kind, numbered when one of that name exists. An investment's
 * figure is its value today, typed like any other, and its module is
 * switched on first: its routes answer 404 without it. A meal voucher
 * card's is what it held at the end of yesterday, as its own form writes
 * it: today's payments still count.
 */
export async function anotherAccount(
  queryClient: QueryClient,
  kind: WelcomeAccountKind,
  balanceCents: number,
) {
  if (kindTakesStatement(kind)) {
    return bankAccount(queryClient, { kind, balanceCents })
  }
  const name = await nextNameOf(queryClient, kind)
  await moduleOnFor(kind)
  const created = await createAccount({ name, type: kind })
  const today = currentDay()
  await saveSnapshot(
    created.id,
    kind === 'meal_voucher' ? previousDay(today) : today,
    { valueCents: balanceCents },
  )
  await afterAccountsChanged(queryClient)
  return created
}

/** A coin the user holds and how much, as an exact decimal string. */
export interface HeldCoin {
  id: string
  symbol: string
  name: string
  quantity: string
}

/**
 * A crypto account by hand and its one line; its value is computed by the
 * API from the price of the day, when there is one. `made`: the account of
 * a try whose line failed, used by the next one.
 */
export async function cryptoAccount(
  queryClient: QueryClient,
  { id, symbol, name, quantity }: HeldCoin,
  made: { current: string | null },
) {
  await moduleOnFor('crypto')
  made.current ??= (
    await createAccount({
      name: await nextNameOf(queryClient, 'crypto'),
      type: 'crypto',
      cryptoSource: 'manual',
    })
  ).id
  await saveHolding(made.current, undefined, {
    assetId: id,
    symbol,
    name,
    quantity,
    location: '',
    investedCents: null,
    note: null,
  })
  await afterHoldingsChanged(queryClient)
}

interface NewAccount {
  name: string
  type: WelcomeAccountKind
  /** Its bank, as « Ta banque ? » names it. */
  institution?: string
  /** Followed by its balance alone (« Solde seul », #775). */
  balanceCents?: number
}

export async function makeAccount(
  queryClient: QueryClient,
  { balanceCents, ...account }: NewAccount,
) {
  const created = await createAccount({
    ...account,
    ...(balanceCents === undefined ? {} : { balanceOnly: true, balanceCents }),
  })
  await afterAccountsChanged(queryClient)
  return created
}
