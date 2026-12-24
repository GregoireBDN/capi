import type { LucideIcon } from 'lucide-react'
import {
  ArrowDownLeftIcon,
  ArrowLeftRightIcon,
  ArrowUpRightIcon,
} from 'lucide-react'
import type { TransactionDto, TransactionKind } from '#/api/types.gen'

/**
 * The steps, screens and words of `ManualTransactionSheet`. Pure values
 * and functions only.
 */

export const LABEL_MAX = 255
export const NOTE_MAX = 2000
/** How long a toast offering "Annuler" stays up. */
export const UNDO_TOAST_MS = 8000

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

export {
  accountTitleOf,
  dateErrorOf,
  defaultDirection,
  MEAL_VOUCHER_CATEGORY_SLUG,
  MEAL_VOUCHER_DAILY_CAP_CENTS,
  signHintOf,
  voucherFitsCategory,
  voucherWhenOf,
} from '@capi/shared/manual-entry'
