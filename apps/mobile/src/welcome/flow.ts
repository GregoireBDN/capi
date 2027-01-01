import { currentDay } from '@capi/shared/calendar'
import { previousDay } from '@capi/shared/days'
import { EMPTY_CHOICES, buildCommitPayload } from '@capi/shared/import-preview'
import { isUnrecognisedFormat } from '@capi/shared/import-errors'
import { moduleOfAccountType } from '@capi/shared/modules'
import { titleBody } from '@capi/shared/titles'
import type { TitleDraft } from '@capi/shared/titles'
import {
  anotherAccountName,
  firstAccountOf,
  kindTakesStatement,
} from '@capi/shared/welcome'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { queryOptions } from '@tanstack/react-query'
import { welcomeControllerSummary } from '#/api'
import type { ImportDetailDto } from '#/api/types.gen'
import { createAccount, saveSnapshot } from '#/accounts/queries'
import type { Asset } from '#/crypto/AssetSearch'
import { saveHolding } from '#/crypto/queries'
import { saveLine } from '#/investments/queries'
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

/**
 * « Taper mon solde »: the checking account at the bank chosen, followed
 * by its balance.
 */
export const firstBalance = (balanceCents: number, bank?: string) =>
  makeAccount({ ...firstAccountOf(bank), balanceCents })

/**
 * The account a first statement goes to: the user's checking account, made
 * now when there is none yet, at the bank chosen in « Ta banque ? ». A
 * savings account is never guessed.
 */
export async function firstAccountId(bank?: string): Promise<string> {
  const accounts = await queryClient.fetchQuery(accountsQuery)
  const checking = accounts.find(
    (account) => takesImports(account) && account.type === 'checking',
  )
  if (checking) return checking.id
  return (await makeAccount(firstAccountOf(bank))).id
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
  balanceCents?: number,
) {
  const name = await nextNameOf(kind)
  if (kindTakesStatement(kind) || balanceCents === undefined) {
    return makeAccount({ name, type: kind, balanceCents })
  }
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

/**
 * A share or a fund kept in the user's PEA or compte-titres (#1955), which
 * is made with its first title, never before: no value is typed, it follows
 * its titles. `made`: the account it goes to, and the one of a try whose
 * title was refused, used by the next one.
 */
export async function keepTitle(
  kind: 'brokerage' | 'securities',
  draft: TitleDraft,
  made: { current: string | null },
) {
  if (made.current === null) {
    await moduleOnFor(kind)
    made.current = (
      await createAccount({ name: await nextNameOf(kind), type: kind })
    ).id
  }
  await saveLine(made.current, draft.title.isin, titleBody(draft))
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
