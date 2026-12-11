import type { LucideIcon } from 'lucide-react'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
} from 'lucide-react'
import type {
  MoneyDirection,
  TransactionDto,
  TransactionKind,
} from '#/api/types.gen'
import { parseEurosToCents } from '#/components/budget'
import { addDays } from '#/components/dates'
import { formatCalendarDate } from '#/lib/money'
import { MAX_AMOUNT_CENTS } from './amount-entry'

/**
 * The steps, screens and words of `ManualTransactionSheet`. Pure values
 * and functions only.
 */

export const LABEL_MAX = 255
export const NOTE_MAX = 2000
/** How long a toast offering "Annuler" stays up. */
export const UNDO_TOAST_MS = 8000

/** Error for the amount typed, or null when valid. */
export function expenseAmountError(text: string): string | null {
  if (text.trim() === '') return 'Indiquez un montant'
  const cents = parseEurosToCents(text)
  if (cents === null) return 'Montant invalide (ex. 12 ou 12,50)'
  if (cents <= 0) return 'Le montant doit être supérieur à 0'
  if (cents > MAX_AMOUNT_CENTS) return 'Montant trop élevé'
  return null
}

/** Error for the day chosen, or null when valid. */
export function dateErrorOf(date: string, today: string): string | null {
  if (date === '') return 'Indiquez une date'
  if (date > today) return 'La date ne peut pas être dans le futur'
  return null
}

/** Sign of the amount when the user did not choose one. */
export function defaultDirection(kind: TransactionKind): MoneyDirection {
  return kind === 'income' ? 'in' : 'out'
}

/**
 * The steps (#398, the owner's direction): the same four whether adding or
 * editing, one decision per screen. The amount comes first, then its
 * category (the owner's request, 2026-12-05): the sum is what one has in
 * mind when paying.
 */
export const STEPS = ['amount', 'category', 'details', 'options'] as const
export type Step = (typeof STEPS)[number]
export const STEP_NAMES: Record<Step, string> = {
  category: 'Catégorie',
  amount: 'Montant',
  details: 'Détails',
  options: 'Options',
}

/**
 * The step an opening shows: adding opens on the amount; an edit on its
 * options, or on its categories when it has none yet (the owner's
 * request) or for « Classer ».
 */
export function openingStep(
  item: TransactionDto | undefined,
  startOnCategory: boolean,
): Step {
  if (!item) return 'amount'
  const uncategorized = item.categoryId === null && item.splits.length === 0
  return startOnCategory || uncategorized ? 'category' : 'options'
}

/** How long after a tap a blur counts as caused by it. */
export const TAP_BLUR_MS = 600

/** Income category of the meal-voucher card's credits (#298). */
export const MEAL_VOUCHER_CATEGORY_SLUG = 'meal_vouchers'

/** Meal vouchers pay at most 25 € a day (the legal cap, checked by the API). */
export const MEAL_VOUCHER_DAILY_CAP_CENTS = 2_500

/** Expense categories a meal-voucher card pays: « Payé avec » offers it. */
const VOUCHER_PAID_SLUGS: ReadonlySet<string> = new Set([
  'restaurants_cafes',
  'groceries',
])

/** Whether the meal-voucher card can pay (or be credited) this category. */
export function voucherFitsCategory(
  kind: TransactionKind,
  slug: string | undefined,
): boolean {
  if (kind === 'transfer' || slug === undefined) return false
  return kind === 'expense'
    ? VOUCHER_PAID_SLUGS.has(slug)
    : slug === MEAL_VOUCHER_CATEGORY_SLUG
}

/** The card's day, said in words: « aujourd’hui », « hier », or its date. */
export function voucherWhenOf(day: string, today: string): string {
  if (day === today) return 'aujourd’hui'
  if (day === addDays(today, -1)) return 'hier'
  return `le ${formatCalendarDate(day)}`
}

/** A kind's icon, as on its tile (#396). */
export const KIND_ICONS: Record<TransactionKind, LucideIcon> = {
  expense: ArrowUpRightIcon,
  income: ArrowDownLeftIcon,
  transfer: ArrowLeftRightIcon,
}

const TITLES: Record<TransactionKind, [add: string, edit: string]> = {
  expense: ['Ajouter une dépense', 'Modifier la dépense'],
  income: ['Ajouter un revenu', 'Modifier le revenu'],
  transfer: ['Ajouter un virement', 'Modifier le virement'],
}

/** The sheet's title: adding, editing, or editing a bank row. */
export function sheetTitle(
  kind: TransactionKind,
  { editing, bank }: { editing: boolean; bank: boolean },
): string {
  const [addTitle, editTitle] = TITLES[kind]
  if (!editing) return addTitle
  return bank ? 'Modifier l’opération' : editTitle
}

/**
 * The screens adding an expense opens from its steps (#398), in the same
 * frame, ‹ back: who paid, who shares it, my part of what someone paid.
 */
export type AddDetour = 'payer' | 'share' | 'mine'
const ADD_DETOURS: readonly string[] = ['payer', 'share', 'mine']
export const isAddDetour = (detour: string): detour is AddDetour =>
  ADD_DETOURS.includes(detour)
export const ADD_DETOUR_TITLES: Record<AddDetour, string> = {
  payer: 'Qui a payé ?',
  share: 'J’ai payé pour quelqu’un',
  mine: 'Ma part',
}

/** « Payé avec », « Crédité sur » or « Compte ». */
export function accountTitleOf(
  kind: TransactionKind,
  { canShare, transferAdd }: { canShare: boolean; transferAdd: boolean },
): string {
  if (kind === 'expense') return canShare ? 'Payé par' : 'Payé avec'
  if (kind === 'income') return 'Crédité sur'
  return transferAdd ? 'Depuis' : 'Compte'
}

/** What `signHintOf` reads. */
interface SignHintInput {
  kind: TransactionKind
  direction: MoneyDirection
  /** Adding a transfer: its two accounts, once chosen. */
  transfer: { from?: string; to?: string } | null
  /** The category's name, once known. */
  categoryName: string | null
}

/** What the sign means, when it is not the kind's own (or a transfer). */
export function signHintOf({
  kind,
  direction,
  transfer,
  categoryName,
}: SignHintInput): string | null {
  if (transfer) {
    return transfer.from && transfer.to
      ? `De ${transfer.from} vers ${transfer.to}`
      : 'D’un compte à l’autre : les deux se choisissent dans les détails'
  }
  if (kind === 'transfer') {
    return direction === 'in' ? 'Entre sur le compte' : 'Sort du compte'
  }
  if (direction === defaultDirection(kind)) return null
  return kind === 'expense'
    ? `Un remboursement : déduit de ${categoryName || 'ses dépenses'}`
    : `Un revenu rendu : déduit de ${categoryName || 'ses revenus'}`
}
