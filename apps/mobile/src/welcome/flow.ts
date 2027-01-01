import { currentDay } from '@capi/shared/calendar'
import { previousDay } from '@capi/shared/days'
import { EMPTY_CHOICES, buildCommitPayload } from '@capi/shared/import-preview'
import { isUnrecognisedFormat } from '@capi/shared/import-errors'
import { moduleOfAccountType } from '@capi/shared/modules'
import { anotherAccountName, kindTakesStatement } from '@capi/shared/welcome'
import { isEmptyBankAccount } from '@capi/shared/welcome-worth'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { queryOptions } from '@tanstack/react-query'
import { welcomeControllerSummary } from '#/api'
import type { ImportDetailDto } from '#/api/types.gen'
import { createAccount, saveSnapshot, updateAccount } from '#/accounts/queries'
import type { Asset } from '#/crypto/AssetSearch'
import { saveHolding } from '#/crypto/queries'
import type { PickedFile } from '#/lib/pick-files'
import { accountsQuery, dataOf, queryClient, refreshAll } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { switchModuleTo } from '#/settings/queries'
import {
  commitImport,
  previewFile,
  removeImport,
  takesImports,
} from '#/statements/queries'

/**
 * `GET /api/welcome/summary` (#1535): « Ton mois » and what Capi found, read
 * once the import is confirmed.
 */
export const welcomeSummaryQuery = queryOptions({
  queryKey: ['welcome', 'summary'] as const,
  queryFn: () => dataOf(welcomeControllerSummary<true>()),
  staleTime: 0,
})

interface NewAccount {
  name: string
  type: WelcomeAccountKind
  /** Its bank, as « Ta banque ? » names it. */
  institution?: string
  /** Followed by its balance alone (« Solde seul », #775). */
  balanceCents?: number
}

async function makeAccount({ balanceCents, ...account }: NewAccount) {
  const created = await createAccount({
    ...account,
    ...(balanceCents === undefined ? {} : { balanceOnly: true, balanceCents }),
  })
  await refreshAll()
  return created
}

/** A bank account of its own, named by its kind (« Compte courant 2 »). */
export async function bankAccount({
  kind,
  bank,
  balanceCents,
}: {
  kind: WelcomeAccountKind
  bank?: string
  balanceCents?: number
}) {
  return makeAccount({
    name: await nextNameOf(kind),
    type: kind,
    ...(bank ? { institution: bank } : {}),
    balanceCents,
  })
}

/**
 * The account a statement goes to: one of its kind made for a statement
 * then dropped, still empty, else a new one. `bank`: the one chosen in « Ta
 * banque ? », a checking account only.
 */
export async function statementAccountId(
  kind: WelcomeAccountKind,
  bank?: string,
): Promise<string> {
  const accounts = await queryClient.fetchQuery(accountsQuery)
  const empty = accounts.find(
    (account) =>
      account.type === kind &&
      takesImports(account) &&
      isEmptyBankAccount(account),
  )
  if (!empty) return (await bankAccount({ kind, bank })).id
  if ((empty.institution ?? undefined) !== bank) {
    await updateAccount(empty.id, { institution: bank ?? null })
  }
  return empty.id
}

/** « Son nom »: an account of « Tu as » under another name. */
export async function renameAccount(id: string, name: string) {
  await updateAccount(id, { name })
  await refreshAll()
}

/** The module an account of that kind belongs to, on: its routes need it. */
async function moduleOnFor(kind: WelcomeAccountKind) {
  const module = moduleOfAccountType(kind)
  if (module) await switchModuleTo(module, true)
}

async function nextNameOf(kind: WelcomeAccountKind) {
  const accounts = await queryClient.fetchQuery(accountsQuery)
  return anotherAccountName(
    kind,
    accounts.map((account) => account.name),
  )
}

/**
 * Another account of the user, from a line of « Tu as »: always a new one,
 * named by its kind. An investment's figure is its value today, and its
 * module is switched on first: its routes answer 404 without it. A meal
 * voucher card's is what it held at the end of yesterday, as its own form
 * writes it: today's payments still count.
 */
export async function anotherAccount(
  kind: WelcomeAccountKind,
  balanceCents: number,
) {
  if (kindTakesStatement(kind)) return bankAccount({ kind, balanceCents })
  const name = await nextNameOf(kind)
  await moduleOnFor(kind)
  const created = await createAccount({ name, type: kind })
  const today = currentDay()
  await saveSnapshot(
    created.id,
    kind === 'meal_voucher' ? previousDay(today) : today,
    { valueCents: balanceCents },
  )
  await refreshAll()
  return created
}

/**
 * A crypto account by hand and its one line, the quantity as an exact
 * decimal string; its value is computed by the API from the price of the
 * day, when there is one. `made`: the account of a try whose line failed,
 * used by the next one.
 */
export async function cryptoAccount(
  { id, symbol, name }: Asset,
  quantity: string,
  made: { current: string | null },
) {
  await moduleOnFor('crypto')
  made.current ??= (
    await createAccount({
      name: await nextNameOf('crypto'),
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
  await refreshAll()
}

/** What reading a statement gave; `unknown`: no format Capi knows. */
export type FirstStatement = { read: ImportDetailDto } | { unknown: true }

/** The file read into a preview: nothing written but the pending import. */
export async function readStatement(
  file: PickedFile,
  accountId: string,
): Promise<FirstStatement> {
  try {
    return { read: await previewFile(file, accountId) }
  } catch (error) {
    if (isUnrecognisedFormat(refusal(error))) return { unknown: true }
    throw error
  }
}

/** « Continuer »: every new row, each with the category Capi gave it. */
export const confirmStatement = (detail: ImportDetailDto) =>
  commitImport(
    detail.id,
    buildCommitPayload(detail.preview?.rows ?? [], EMPTY_CHOICES),
  )

/** « Annuler »: the pending import is dropped, nothing was written. */
export const cancelStatement = (detail: ImportDetailDto) =>
  removeImport(detail.id)
