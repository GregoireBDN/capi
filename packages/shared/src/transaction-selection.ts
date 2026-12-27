import { plural } from './plural'
import { KIND_LABELS } from './transaction-labels'
import type { TransactionKind } from './transaction-labels'

/**
 * Selecting several operations and changing them at once (#1480, #1510):
 * the rules the web page and the phone app share. Selecting is a mode of the
 * list: it starts with « Sélectionner » or a long press on a row, a tap then
 * ticks a row instead of opening it, and it ends with the bar's ✕ or the
 * last row unticked.
 */
export interface Selection {
  selecting: boolean
  selected: ReadonlySet<string>
}

export const NO_SELECTION: Selection = {
  selecting: false,
  selected: new Set(),
}

/** « Sélectionner »: the mode starts with nothing ticked. */
export const startSelecting = (selection: Selection): Selection => ({
  ...selection,
  selecting: true,
})

/** A long press on a row: the mode starts with that row ticked. */
export const selectFrom = (selection: Selection, id: string): Selection => ({
  selecting: true,
  selected: new Set(selection.selected).add(id),
})

/** A tap while selecting; the last row unticked ends the mode. */
export function tickRow(
  selection: Selection,
  id: string,
  on: boolean,
): Selection {
  const selected = new Set(selection.selected)
  if (on) selected.add(id)
  else selected.delete(id)
  return { selecting: selected.size > 0 && selection.selecting, selected }
}

/** The select-all box: every row, or none (the mode goes on). */
export const tickAll = (
  selection: Selection,
  ids: readonly string[],
  on: boolean,
): Selection => ({
  ...selection,
  selected: on ? new Set(ids) : NO_SELECTION.selected,
})

/** What the bar's keys read of a ticked operation. */
interface Ticked {
  categoryId: string | null
  isOneOff: boolean
  needsReview: boolean
}

/**
 * Which of the bar's keys can act on the ticked operations. A categorized
 * operation has its category's kind (#368): « Type » changes it alone only
 * when none has a category. « Exceptionnelle » takes the mark off when all
 * carry it, and puts it otherwise. « Revue » needs one that waits.
 */
export function bulkKeys(items: readonly Ticked[]) {
  return {
    kind: !items.some((item) => item.categoryId !== null),
    allOneOff: items.every((item) => item.isOneOff),
    review: items.some((item) => item.needsReview),
  }
}

/** The changes of a bulk update: the API's, without its ids. */
export interface BulkChange {
  categoryId?: string | null
  kind?: TransactionKind
  isOneOff?: boolean
  needsReview?: boolean
}

/** The toast of a change applied to a selection: « 3 opérations validées ». */
export function describeBulkChange(
  count: number,
  changes: BulkChange,
  category: { name: string } | undefined,
): string {
  const n = plural(count, 'opération', 'opérations')
  if (category)
    return `${n} ${count > 1 ? 'classées' : 'classée'} dans « ${category.name} »`
  if (changes.kind)
    return `Type « ${KIND_LABELS[changes.kind]} » appliqué à ${n}`
  if (changes.isOneOff !== undefined) {
    return changes.isOneOff
      ? `${n} ${count > 1 ? 'marquées exceptionnelles' : 'marquée exceptionnelle'}`
      : `${n} ${count > 1 ? 'ne sont plus exceptionnelles' : 'n’est plus exceptionnelle'}`
  }
  return changes.needsReview
    ? `${n} ${count > 1 ? 'remises' : 'remise'} à revoir`
    : `${n} ${count > 1 ? 'validées' : 'validée'}`
}

/** What « Annuler » reads of an operation as it was. */
interface Restorable {
  id: string
  categoryId: string | null
  ruleId: string | null
  kind: TransactionKind
  isOneOff: boolean
  needsReview: boolean
  counterpartAccountId: string | null
}

/** The body of an update that puts an operation back (the API's). */
export interface RestoreBody {
  categoryId: string | null
  ruleId?: string
  kind: TransactionKind
  isOneOff: boolean
  needsReview: boolean
  counterpartAccountId?: string | null
}

/**
 * Body that puts a transaction back as it was before a correction (undo):
 * category, kind, one-off and review flags. A rule categorization is restored
 * with its rule, so rules keep managing it; a manual one stays manual. The
 * note is left out: bulk updates cannot carry it.
 */
export function restoreBody(item: Restorable): RestoreBody {
  return {
    categoryId: item.categoryId,
    ...(item.categoryId && item.ruleId ? { ruleId: item.ruleId } : {}),
    kind: item.kind,
    isOneOff: item.isOneOff,
    needsReview: item.needsReview,
    // A transfer's link (#296), taken one transaction at a time; any other
    // kind has none.
    ...(item.kind === 'transfer'
      ? { counterpartAccountId: item.counterpartAccountId }
      : {}),
  }
}

export interface RestoreRequest {
  body: RestoreBody
  ids: string[]
  /** One update per id: a transfer's link is not a bulk change. */
  oneByOne: boolean
}

/**
 * The requests that put `previous` back (see `restoreBody`): identical
 * restores are grouped into one bulk update.
 */
export function restoreRequests(
  previous: readonly Restorable[],
): RestoreRequest[] {
  const groups = new Map<string, RestoreRequest>()
  for (const item of previous) {
    const body = restoreBody(item)
    const key = JSON.stringify(body)
    const group = groups.get(key) ?? {
      body,
      ids: [],
      oneByOne: body.counterpartAccountId !== undefined,
    }
    group.ids.push(item.id)
    groups.set(key, group)
  }
  return [...groups.values()].map((group) => ({
    ...group,
    oneByOne: group.oneByOne || group.ids.length === 1,
  }))
}
