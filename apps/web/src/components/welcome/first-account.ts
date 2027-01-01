import {
  anotherAccountName,
  firstAccountOf,
  kindTakesStatement,
} from '@capi/shared/welcome'
import { moduleOfAccountType } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import type { QueryClient } from '@tanstack/react-query'
import { modulesControllerSwitch } from '#/api'
import {
  afterAccountsChanged,
  createAccount,
  saveSnapshot,
} from '#/components/account-core'
import { afterHoldingsChanged, saveHolding } from '#/components/crypto'
import { currentDay } from '@capi/shared/calendar'
import { previousDay } from '@capi/shared/days'
import { accountsQuery, isImportedAccount } from '#/lib/queries'

/**
 * The account a first statement goes to: the user's checking account, made
 * now when there is none yet, at the bank chosen in « Ta banque ? ». A
 * savings account is never guessed.
 */
export async function firstAccountId(queryClient: QueryClient, bank?: string) {
  const accounts = await queryClient.fetchQuery(accountsQuery)
  const checking = accounts.find(
    (account) => isImportedAccount(account) && account.type === 'checking',
  )
  if (checking) return checking.id
  return (await makeAccount(queryClient, firstAccountOf(bank))).id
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
  balanceCents?: number,
) {
  const name = await nextNameOf(queryClient, kind)
  if (kindTakesStatement(kind) || balanceCents === undefined) {
    return makeAccount(queryClient, { name, type: kind, balanceCents })
  }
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

/**
 * An account filled by what it holds, empty for now (#1955): no value is
 * typed, it follows its titles. Its module is switched on first.
 */
export async function emptyAccount(
  queryClient: QueryClient,
  kind: WelcomeAccountKind,
) {
  await moduleOnFor(kind)
  return makeAccount(queryClient, {
    name: await nextNameOf(queryClient, kind),
    type: kind,
  })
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
