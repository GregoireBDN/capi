/**
 * The welcome in four steps (#1536 on the web, #1537 in the phone app):
 * what a first statement's preview found, how « Ton mois » is told from
 * `GET /api/welcome/summary`, and which needs start ticked. The figures are
 * the API's; these helpers only choose and phrase them. Integer cents.
 */

import { monthOf, monthWord } from './calendar'
import { formatWholeEuros } from './money'
import { MODULES, OFFERED_MODULES } from './modules'
import type { ModuleId } from './modules'
import { plural } from './plural'

/** What these rules read of a row of the import's preview. */
export interface WelcomePreviewRow {
  status: 'new' | 'duplicate' | 'conflict'
  categoryId: string | null
}

/** What these rules read of `ImportDetailDto`. */
export interface WelcomePreview {
  periodStart: string | null
  periodEnd: string | null
  preview: {
    issues: readonly unknown[]
    ignoredColumns: readonly unknown[]
    rows: readonly WelcomePreviewRow[]
    unmatchedManual: readonly unknown[]
    missingExpected: readonly unknown[]
  } | null
}

/**
 * Whether a preview has something to decide: an unknown column, an invalid
 * line, a conflict, or a row that touches what was typed by hand. It is
 * then confirmed on the usual review page, never from the welcome, so
 * nothing is imported or left out silently.
 */
export function previewNeedsReview({ preview }: WelcomePreview): boolean {
  if (preview === null) return true
  return (
    preview.issues.length > 0 ||
    preview.ignoredColumns.length > 0 ||
    preview.unmatchedManual.length > 0 ||
    preview.missingExpected.length > 0 ||
    preview.rows.some((row) => row.status === 'conflict') ||
    !preview.rows.some((row) => row.status === 'new')
  )
}

/** What « Capi lit » found in a statement. */
export interface PreviewFound {
  /** Rows the confirmation will write. */
  operations: number
  /** Distinct categories Capi gave them. */
  categories: number
  /** Calendar months the file spans, 0 without dates. */
  months: number
}

const MONTHS_A_YEAR = 12

export function previewFound(detail: WelcomePreview): PreviewFound {
  const rows = (detail.preview?.rows ?? []).filter(
    (row) => row.status === 'new',
  )
  const categories = new Set(
    rows.flatMap((row) => (row.categoryId === null ? [] : [row.categoryId])),
  )
  return {
    operations: rows.length,
    categories: categories.size,
    months: monthsSpanned(detail.periodStart, detail.periodEnd),
  }
}

function monthsSpanned(start: string | null, end: string | null): number {
  if (start === null || end === null) return 0
  const [fromYear, fromMonth] = monthOf(start).split('-').map(Number)
  const [toYear, toMonth] = monthOf(end).split('-').map(Number)
  return (
    Math.max((toYear - fromYear) * MONTHS_A_YEAR + toMonth - fromMonth, 0) + 1
  )
}

/** « Capi lit 3 mois », or « Capi lit ton relevé » without dates. */
export function readingTitle({ months }: PreviewFound): string {
  return months > 0
    ? `Capi lit ${plural(months, 'mois', 'mois')}`
    : 'Capi lit ton relevé'
}

/** The lines of « Capi lit », in the order they show up. */
export function foundLines(found: PreviewFound): string[] {
  return [
    plural(found.operations, 'opération'),
    ...(found.categories > 0 ? [plural(found.categories, 'catégorie')] : []),
  ]
}

/** What these rules read of `WelcomeSummaryDto`. */
export interface WelcomeCategory {
  categoryId: string | null
  name: string | null
  color: string | null
  icon: string | null
  spentCents: number
}

export interface WelcomeMonth {
  month: string
  status: 'complete' | 'partial' | 'empty'
  throughDay: number | null
  expenseCents: number
  categories: readonly WelcomeCategory[]
  restCents: number
}

export interface WelcomeSummary {
  month: WelcomeMonth | null
  recurring: { count: number; monthlyCents: number } | null
  savedCents: number | null
  suggested: readonly ModuleId[]
}

export const NO_CATEGORY_NAME = 'Sans catégorie'

/** « Dépensé en novembre », or « Dépensé au 12 novembre » for a partial month. */
export function spentLabel(month: WelcomeMonth): string {
  const word = monthWord(month.month)
  if (month.status === 'partial' && month.throughDay !== null) {
    const day = month.throughDay === 1 ? '1er' : String(month.throughDay)
    return `Dépensé au ${day} ${word}`
  }
  return `Dépensé en ${word}`
}

/** One part of the month's bar and its legend. */
export interface WelcomePart {
  key: string
  label: string
  value: number
  /** Null: the category has no colour of its own (the screen's neutral). */
  color: string | null
  /** « Le reste »: what the other categories add up to. */
  rest: boolean
}

/** The month's bar: its biggest categories, then « Le reste ». */
export function monthParts(month: WelcomeMonth): WelcomePart[] {
  const parts: WelcomePart[] = month.categories
    .filter((category) => category.spentCents > 0)
    .map((category) => ({
      key: category.categoryId ?? 'none',
      label: category.name ?? NO_CATEGORY_NAME,
      value: category.spentCents,
      color: category.categoryId === null ? null : category.color,
      rest: false,
    }))
  if (month.restCents > 0) {
    parts.push({
      key: 'rest',
      label: 'Le reste',
      value: month.restCents,
      color: null,
      rest: true,
    })
  }
  return parts
}

/** One thing found, as a card under the month's figure. */
export type WelcomeCard =
  | {
      kind: 'category'
      title: string
      subtitle: string
      amount: string
      category: WelcomeCategory
    }
  | {
      kind: 'recurring' | 'saved'
      title: string
      subtitle: string
      amount: string
    }

/**
 * Up to three cards: the biggest category, what comes back each month,
 * what was set aside. One with nothing to say is left out.
 */
export function welcomeCards(summary: WelcomeSummary): WelcomeCard[] {
  const { month, recurring, savedCents } = summary
  if (month === null) return []
  const cards: WelcomeCard[] = []
  const biggest = month.categories.find((category) => category.spentCents > 0)
  if (biggest) {
    cards.push({
      kind: 'category',
      title: biggest.name ?? NO_CATEGORY_NAME,
      subtitle: 'Le plus gros poste',
      amount: formatWholeEuros(biggest.spentCents),
      category: biggest,
    })
  }
  if (recurring !== null && recurring.count > 0) {
    cards.push({
      kind: 'recurring',
      title: plural(recurring.count, 'abonnement'),
      subtitle: 'Chaque mois',
      amount: formatWholeEuros(recurring.monthlyCents),
    })
  }
  if (savedCents !== null && savedCents > 0) {
    cards.push({
      kind: 'saved',
      title: 'Mis de côté',
      subtitle: `En ${monthWord(month.month)}`,
      amount: formatWholeEuros(savedCents),
    })
  }
  return cards
}

/**
 * The needs of « On garde quoi ? », what Capi found first, each in the
 * welcome's order.
 */
export function offeredNeeds(suggested: readonly ModuleId[]): ModuleId[] {
  const found = OFFERED_MODULES.filter((id) => suggested.includes(id))
  return [...found, ...OFFERED_MODULES.filter((id) => !found.includes(id))]
}

/** The needs ticked at first: those already on, and what Capi found. */
export function tickedNeeds(
  enabled: (id: ModuleId) => boolean,
  suggested: readonly ModuleId[],
): Set<ModuleId> {
  return new Set(
    OFFERED_MODULES.filter((id) => suggested.includes(id) || enabled(id)),
  )
}

/**
 * A need's words: what was found when Capi found it (« 6 abonnements
 * trouvés », short enough for one line at 320px), else the need itself.
 */
export function needLabel(
  id: ModuleId,
  summary: WelcomeSummary | undefined,
): string {
  const count = summary?.recurring?.count ?? 0
  if (id === 'subscriptions' && summary?.suggested.includes(id) && count > 0) {
    return count > 1 ? `${count} abonnements trouvés` : '1 abonnement trouvé'
  }
  return MODULES[id].need
}

/**
 * The kinds of account the welcome makes, in the order it offers them: the
 * bank accounts, then the investments whose value is typed (never a crypto
 * account: its value is computed).
 */
export const WELCOME_ACCOUNT_KINDS = [
  'savings',
  'checking',
  'brokerage',
  'life_insurance',
  'employee_savings',
  'securities',
] as const
export type WelcomeAccountKind = (typeof WELCOME_ACCOUNT_KINDS)[number]

/** A bank account takes a statement; an investment only its value today. */
export function kindTakesStatement(kind: WelcomeAccountKind): boolean {
  return kind === 'checking' || kind === 'savings'
}

/** The account the welcome makes first: no form before it. */
export const FIRST_ACCOUNT_NAME = 'Compte courant'

/**
 * The first account, as the welcome makes it: a checking account that
 * carries the bank chosen in « Ta banque ? » (its logo then shows beside
 * it everywhere); no bank for « Autre banque ».
 */
export function firstAccountOf(bank: string | undefined) {
  return {
    name: FIRST_ACCOUNT_NAME,
    type: 'checking' as const,
    ...(bank ? { institution: bank } : {}),
  }
}

/** The name each kind's account gets, and its tile's label. */
export const WELCOME_KIND_NAMES: Record<WelcomeAccountKind, string> = {
  checking: FIRST_ACCOUNT_NAME,
  savings: 'Livret',
  brokerage: 'PEA',
  life_insurance: 'Assurance vie',
  employee_savings: 'Épargne salariale',
  securities: 'Compte-titres',
}

/**
 * The name of another account added from the welcome: its kind, numbered
 * from 2 when the user already has one of that name (« Livret 2 »).
 */
export function anotherAccountName(
  kind: WelcomeAccountKind,
  taken: readonly string[],
): string {
  const base = WELCOME_KIND_NAMES[kind]
  if (!taken.includes(base)) return base
  let number = 2
  while (taken.includes(`${base} ${number}`)) number += 1
  return `${base} ${number}`
}

/**
 * How long the welcome waits for a statement confirmed outside it (the
 * bank's own pages, a preview with something to decide): past it, the
 * statement's page ends in Relevés as usual.
 */
export const WELCOME_WAIT_MS = 30 * 60_000

/** Whether the welcome, left at `since` (ms), still waits at `now`. */
export const welcomeStillWaits = (since: number | null, now: number): boolean =>
  since !== null && now >= since && now - since < WELCOME_WAIT_MS

/** An account of the bank just connected, as the welcome reads it. */
export interface WelcomeBankAccount {
  id: string
  kind: string
  currency: string
}

/** An account of Capi, as the welcome reads it. */
export interface WelcomeHeldAccount {
  id: string
  type: string
  name: string
  /** Fed by statements: not one followed by its balance alone, nor archived. */
  takesImports: boolean
}

/** An account found at the bank, as « Tes comptes » shows it. */
export interface WelcomeFoundAccount {
  /** The bank's account. */
  id: string
  kind: 'checking' | 'savings'
  /** Its name in Capi: the user may change it before it is made. */
  name: string
  /** The account of Capi it feeds; null: one is made under `name`. */
  accountId: string | null
}

/**
 * The accounts found at a bank connected from the welcome, shown to the
 * user before anything is read (the owner, 2026-12-27: no « which
 * account? » panel in a welcome, and no account made unseen): its checking
 * and savings accounts in euros, each on an account of that kind that
 * takes statements and is not already taken, else on one to make, named
 * by its kind. Anything else is left out and feeds nothing.
 */
export function welcomeFoundAccounts(
  opened: readonly WelcomeBankAccount[],
  held: readonly WelcomeHeldAccount[],
): WelcomeFoundAccount[] {
  const taken = new Set<string>()
  const names = held.map((account) => account.name)
  const found: WelcomeFoundAccount[] = []
  for (const { id, kind, currency } of opened) {
    if ((kind !== 'checking' && kind !== 'savings') || currency !== 'EUR')
      continue
    const free = held.find(
      (own) => own.type === kind && own.takesImports && !taken.has(own.id),
    )
    if (free) {
      taken.add(free.id)
      found.push({ id, kind, name: free.name, accountId: free.id })
      continue
    }
    const name = anotherAccountName(kind, names)
    names.push(name)
    found.push({ id, kind, name, accountId: null })
  }
  // The current account first, whatever the bank's order.
  return found.sort(
    (a, b) => Number(a.kind !== 'checking') - Number(b.kind !== 'checking'),
  )
}

/** Whether every account to make has a name. */
export const foundAccountsNamed = (
  found: readonly WelcomeFoundAccount[],
): boolean => found.every(({ name }) => name.trim() !== '')

/**
 * What each account of the bank feeds once the user continues from « Tes
 * comptes »: the accounts to make are made by `create` under their name.
 */
export async function welcomeBankFeeds(
  opened: readonly WelcomeBankAccount[],
  found: readonly WelcomeFoundAccount[],
  create: (
    kind: 'checking' | 'savings',
    name: string,
  ) => Promise<{ id: string }>,
): Promise<Record<string, string | null>> {
  const feeds: Record<string, string | null> = {}
  for (const { id } of opened) {
    const account = found.find((one) => one.id === id)
    feeds[id] = !account
      ? null
      : (account.accountId ??
        (await create(account.kind, account.name.trim())).id)
  }
  return feeds
}

/** The welcome's screens, the same on the web and in the phone app. */
export type WelcomeStep =
  | 'ways'
  | 'guide'
  | 'bank'
  | 'accounts'
  | 'another'
  | 'balance'
  | 'reading'
  | 'month'
  | 'needs'
  | 'key'

/**
 * The screen a way back goes to, the app's swipe from the left edge (the
 * owner, 2026-12-28: it closed the whole welcome) and the browser's back
 * on the web (#1589); null where there is none, or where a key decides
 * (« Capi lit », « Ton mois »). `another`: an account is being added after
 * the first.
 */
export function welcomeStepBefore(
  step: WelcomeStep,
  another: boolean,
): WelcomeStep | null {
  if (step === 'guide' || step === 'bank' || step === 'accounts') return 'ways'
  if (step === 'balance') return another ? 'another' : 'ways'
  if (step === 'another' || step === 'needs') return 'month'
  if (step === 'key') return 'needs'
  return null
}

/** Where each screen is of the four steps (the dots under the screen). */
const WELCOME_DOTS: Record<WelcomeStep, 1 | 2 | 3 | 4> = {
  ways: 1,
  guide: 1,
  bank: 1,
  accounts: 1,
  balance: 1,
  reading: 2,
  month: 3,
  another: 3,
  needs: 4,
  key: 4,
}

/**
 * The dot lit under a screen. Another account (`another`) is part of « Ton
 * mois », whatever its screen.
 */
export function welcomeDot(step: WelcomeStep, another: boolean): 1 | 2 | 3 | 4 {
  const ends = step === 'needs' || step === 'key'
  return another && !ends ? 3 : WELCOME_DOTS[step]
}
