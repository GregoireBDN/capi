import { centsToInput, parseEurosToCents } from './amounts'
import { sharedByOf, sharingBody } from './category-sharing'
import type { SharedBy } from './category-sharing'
import { partsOf, shareDirectionOf, shareDraftOf, sharesOf } from './shares'
import type { ShareDraft } from './shares'
import { fieldChanges, manualBody, signedCents } from './transaction-edit'
import type {
  EditedRow,
  EditFields,
  ManualFieldChanges,
  RowFieldChanges,
} from './transaction-edit'
import { splitParts, typedSplitParts } from './transaction-split'
import type { SplitPartDraft } from './transaction-split'

/** How often a followed series comes back (#784). */
export type FollowCadence = 'monthly' | 'weekly'

/** What the draft reads of a transaction. */
export interface DraftRow extends EditedRow {
  ruleId: string | null
  counterpartAccountId: string | null
  splits: readonly { categoryId: string; amountCents: number }[]
  shares: readonly {
    direction: string
    contactId: string
    contactName: string
    amountCents: number
    splitId: string | null
    /** `category`: made by the sharing of its category (#1879). */
    origin: string
  }[]
  /** « Juste pour moi »: its category's sharing leaves it alone. */
  justForMe: boolean
  prepaidItemId: string | null
  prepaidTermMonths: number | null
  recurringItem: { cadence: string } | null
  envelopeId: string | null
  envelopeAmountCents: number | null
  repayments: readonly {
    id: string
    splitId: string | null
    receivableId: string
    amountCents: number
  }[]
}

/** A shared charge still to come, paid ahead (#1038). */
export interface AdvanceItem {
  recurringItemId: string
  month: string
  amountCents: number
}

/** The `repayments` of the editor's save. */
export interface RepaymentsBody {
  unlink?: string[]
  link?: {
    splitId?: string
    items: { receivableId: string; amountCents: number }[]
  }
  unlinkAdvances?: string[]
  advance?: { splitId?: string; items: AdvanceItem[] }
}

/** The API's `SaveTransactionEditDto`, as the draft fills it. */
export interface EditBody {
  restoreBankValues?: boolean
  manual?: ManualFieldChanges
  changes?: RowChanges
  split?: { parts: { categoryId: string; amountCents: number }[] } | null
  shares?: {
    shares: { contactId?: string; contactName?: string; amountCents: number }[]
  }
  prepaidTermMonths?: number | null
  recurringCadence?: FollowCadence | null
  envelope?: { envelopeId: string; amountCents?: number } | null
  repayments?: RepaymentsBody
}

/** The API's `UpdateTransactionDto`, with what only the draft changes. */
export interface RowChanges extends RowFieldChanges {
  counterpartAccountId?: string | null
  ruleId?: string | null
  justForMe?: boolean
}

/** One item a transfer repays, chosen in « On me rembourse » / « Je rembourse ». */
export interface RepaymentLinkItem {
  receivableId: string
  amountCents: number
  /** Who owes it, and what, to say it before saving. */
  contactName: string
  label: string
}

/** A shared charge still to come this money in pays ahead (#1038). */
interface AdvanceDraftItem extends AdvanceItem {
  /** The charge's name and whose share it is, to say it before saving. */
  name: string
  contactName: string
}

/** What the repayment screen changes: links to drop, items to link. */
export interface RepaymentDraft {
  /** Repayments linked now (`repayments[].id`) to unlink. */
  unlink: string[]
  /** Items to link, with the part of a split transfer they go on. */
  link: { splitId?: string; items: RepaymentLinkItem[] } | null
  /** Advances paid with it (`advances[].id` of its options) to unlink. */
  unlinkAdvances: string[]
  /** Shared charges still to come it pays ahead (#1038). */
  advance: { splitId?: string; items: AdvanceDraftItem[] } | null
}

export const NO_REPAYMENT_CHANGE: RepaymentDraft = {
  unlink: [],
  link: null,
  unlinkAdvances: [],
  advance: null,
}

/** The `repayments` of the editor's save, or undefined when unchanged. */
export function repaymentBody({
  unlink,
  link,
  unlinkAdvances,
  advance,
}: RepaymentDraft): RepaymentsBody | undefined {
  if (!unlink.length && !link && !unlinkAdvances.length && !advance) {
    return undefined
  }
  return {
    ...(unlink.length > 0 ? { unlink } : {}),
    ...(link
      ? {
          link: {
            ...(link.splitId ? { splitId: link.splitId } : {}),
            items: link.items.map(({ receivableId, amountCents }) => ({
              receivableId,
              amountCents,
            })),
          },
        }
      : {}),
    ...(unlinkAdvances.length > 0 ? { unlinkAdvances } : {}),
    ...(advance
      ? {
          advance: {
            ...(advance.splitId ? { splitId: advance.splitId } : {}),
            items: advance.items.map(
              ({ recurringItemId, month, amountCents }) => ({
                recurringItemId,
                month,
                amountCents,
              }),
            ),
          },
        }
      : {}),
  }
}

/**
 * The `repayments` putting back what an edit linked or unlinked, or null
 * when it cannot be undone: a change to what was paid ahead (#1038), whose
 * new links the saved transaction does not list.
 */
export function repaymentUndo(
  previous: DraftRow,
  edit: RepaymentsBody,
  saved: DraftRow,
): RepaymentsBody | null {
  if (edit.advance || edit.unlinkAdvances?.length) return null
  const before = new Set(previous.repayments.map((r) => r.id))
  const after = new Set(saved.repayments.map((r) => r.id))
  const added = saved.repayments.filter((r) => !before.has(r.id))
  const removed = previous.repayments.filter((r) => !after.has(r.id))
  return {
    ...(added.length > 0 ? { unlink: added.map((r) => r.id) } : {}),
    ...(removed.length > 0
      ? {
          link: {
            ...(removed[0].splitId ? { splitId: removed[0].splitId } : {}),
            items: removed.map((r) => ({
              receivableId: r.receivableId,
              amountCents: r.amountCents,
            })),
          },
        }
      : {}),
  }
}

/**
 * The transaction editor's draft (#435, the owner's option B): the editor
 * and every screen of its options change this draft only; « Enregistrer »
 * sends all of it at once (`POST /api/transactions/{id}/edit`), applied in
 * one database transaction. Nothing is saved while editing.
 */

/** What the screens of an edit's « Options » change (#398, #435). */
export interface EditDraft {
  /** A transfer's other account (#296). */
  counterpartAccountId: string | null
  /** The parts of its split as typed, empty when not split. */
  splits: SplitPartDraft[]
  /** Who says how it is shared (#1879): `share` counts by hand only. */
  sharedBy: SharedBy
  /** Who owes the owner what on it (#359). */
  share: ShareDraft
  /** The prepaid term of the item it pays (#314), null when none. */
  prepaidTermMonths: number | null
  /** How often the series it belongs to comes back (#784), null when not followed. */
  recurringCadence: FollowCadence | null
  repayment: RepaymentDraft
  /** « Rétablir les valeurs de la banque » of a row corrected before #398. */
  restoreBank: boolean
  /**
   * The envelope paying this expense or carrying this transfer's money
   * (#430), with the amount as typed (empty: all it can), null when none.
   */
  envelope: { envelopeId: string; amount: string } | null
}

/** The cadence the expense's series is followed at (#784), if any. */
function followedCadence(item: DraftRow): FollowCadence | null {
  const cadence = item.recurringItem?.cadence
  return cadence === 'monthly' || cadence === 'weekly' ? cadence : null
}

/** A transaction's options as the editor opens them: nothing changed. */
export function editDraftOf(item: DraftRow): EditDraft {
  return {
    counterpartAccountId: item.counterpartAccountId,
    splits: splitParts(item).map((part) => ({
      categoryId: part.categoryId,
      amount: centsToInput(Math.abs(part.amountCents)),
    })),
    sharedBy: sharedByOf(item),
    share: shareDraftOf(item),
    prepaidTermMonths: item.prepaidItemId ? item.prepaidTermMonths : null,
    recurringCadence: followedCadence(item),
    repayment: NO_REPAYMENT_CHANGE,
    restoreBank: false,
    envelope: item.envelopeId
      ? {
          envelopeId: item.envelopeId,
          amount:
            item.envelopeAmountCents === null
              ? ''
              : centsToInput(item.envelopeAmountCents),
        }
      : null,
  }
}

/** Who shares it and for how much, comparable across drafts. */
function shareKey(share: ShareDraft, totalCents: number): string {
  const parts = partsOf(share, totalCents)
  return JSON.stringify(
    share.people.map((person, index) => [
      person.contactId ?? `name:${person.name}`,
      parts[index],
    ]),
  )
}

interface EditBodyInput {
  item: DraftRow
  /** The fields as the edit opened, and as they are now. */
  was: EditFields
  fields: EditFields
  /** The options as the edit opened, and as they are now. */
  initial: EditDraft
  draft: EditDraft
}

/**
 * What « Enregistrer » sends: only what changed, each part with the
 * semantics of its own route. Empty when nothing changed (✓ greyed out).
 */
export function editBody({
  item,
  was,
  fields,
  initial,
  draft,
}: EditBodyInput): EditBody {
  const body: EditBody = {}
  const { manual, changes: fieldsChanged } = fieldChanges(item, was, fields)
  if (manual) body.manual = manual
  const changes: RowChanges = fieldsChanged
  // A transfer's other account, only while it stays a transfer (another
  // kind drops it on the server).
  if (
    fields.kind === 'transfer' &&
    draft.counterpartAccountId !== initial.counterpartAccountId
  ) {
    changes.counterpartAccountId = draft.counterpartAccountId
  }
  if (Object.keys(changes).length > 0) body.changes = changes

  // Compared in cents: « 30 » and « 30,00 » are the same part.
  const parts = typedSplitParts(
    draft.splits,
    signedCents(fields) ?? item.amountCents,
  )
  if (
    JSON.stringify(parts) !==
    JSON.stringify(typedSplitParts(initial.splits, item.amountCents))
  ) {
    body.split =
      parts.length > 0
        ? {
            parts: parts.map(({ categoryId, amountCents }) => ({
              categoryId,
              // A part not valid yet: ✓ is refused before (`draftSplitError`).
              amountCents: amountCents ?? 0,
            })),
          }
        : null
  }

  const total = Math.abs(signedCents(fields) ?? item.amountCents)
  Object.assign(body, sharingChange({ item, initial, draft }, total, changes))

  if (draft.prepaidTermMonths !== initial.prepaidTermMonths) {
    body.prepaidTermMonths = draft.prepaidTermMonths
  }
  if (draft.recurringCadence !== initial.recurringCadence) {
    body.recurringCadence = draft.recurringCadence
  }

  const repayments = repaymentBody(draft.repayment)
  if (repayments) body.repayments = repayments

  const envelope = envelopeBody(initial.envelope, draft.envelope)
  if (envelope !== undefined) body.envelope = envelope

  if (draft.restoreBank) body.restoreBankValues = true
  return body
}

/**
 * Who shares it, by hand; or left to its category or to the owner alone
 * (#1879), once that changed: its category then does it on the server.
 */
function sharingChange(
  { item, initial, draft }: Pick<EditBodyInput, 'item' | 'initial' | 'draft'>,
  total: number,
  changes: RowChanges,
): Pick<EditBody, 'shares' | 'changes'> {
  if (draft.sharedBy !== 'hand') {
    if (draft.sharedBy === initial.sharedBy) return {}
    const { justForMe, ...shares } = sharingBody(item, draft.sharedBy)
    return justForMe === undefined
      ? shares
      : { ...shares, changes: { ...changes, justForMe } }
  }
  // Shares follow the amount when split evenly: compared on the amounts.
  const same =
    initial.sharedBy === 'hand' &&
    shareKey(draft.share, total) ===
      shareKey(initial.share, Math.abs(item.amountCents))
  return same ? {} : { shares: { shares: sharesOf(draft.share, total) } }
}

/** The envelope part of an edit (#430): undefined when it did not change. */
function envelopeBody(
  was: EditDraft['envelope'],
  now: EditDraft['envelope'],
): EditBody['envelope'] {
  if (now === null) return was === null ? undefined : null
  const cents = now.amount.trim() === '' ? null : parseEurosToCents(now.amount)
  const wasCents =
    was === null || was.amount.trim() === ''
      ? null
      : parseEurosToCents(was.amount)
  if (was !== null && was.envelopeId === now.envelopeId && cents === wasCents) {
    return undefined
  }
  return {
    envelopeId: now.envelopeId,
    ...(cents !== null && cents > 0 ? { amountCents: cents } : {}),
  }
}

/** An edit with no way back: see `undoBody`. */
function cannotUndo(previous: DraftRow, edit: EditBody): boolean {
  if (edit.restoreBankValues) return true
  const declared =
    edit.prepaidTermMonths !== undefined &&
    edit.prepaidTermMonths !== null &&
    previous.prepaidItemId === null
  // Following a series created or confirmed its item: no way back here.
  const followed =
    Boolean(edit.recurringCadence) && followedCadence(previous) === null
  return declared || followed
}

/** The fields of a row entered by hand an edit changed, as they were. */
function undoManual(
  previous: DraftRow,
  sent: ManualFieldChanges,
): ManualFieldChanges {
  const before = manualBody(previous)
  const manual: ManualFieldChanges = {}
  for (const key of Object.keys(sent) as (keyof typeof before)[]) {
    ;(manual as Record<string, unknown>)[key] = before[key]
  }
  if (manual.amountCents !== undefined) manual.direction = before.direction
  return manual
}

/** Whether an edit moved the row's category or kind. */
function kindMovedBy(edit: EditBody): boolean {
  return (
    edit.changes?.categoryId !== undefined ||
    edit.changes?.kind !== undefined ||
    edit.manual?.categoryId !== undefined ||
    edit.manual?.kind !== undefined
  )
}

/** Where an edit filed the row, put back. */
function undoFiling(previous: DraftRow, edit: EditBody): RowChanges {
  const sent = edit.changes ?? {}
  // A new split filed it in its largest part's category: put the first back.
  const newSplit = edit.split !== undefined && previous.splits.length === 0
  if (sent.categoryId === undefined && sent.kind === undefined && !newSplit) {
    return {}
  }
  const changes: RowChanges = {
    categoryId: previous.categoryId,
    needsReview: previous.needsReview,
  }
  if (previous.categoryId && previous.ruleId) changes.ruleId = previous.ruleId
  if (!previous.categoryId) changes.kind = previous.kind
  return changes
}

/** The row's own changes of an edit, put back. */
function undoChanges(previous: DraftRow, edit: EditBody): RowChanges {
  const sent = edit.changes ?? {}
  const changes = undoFiling(previous, edit)
  if (sent.needsReview !== undefined) changes.needsReview = previous.needsReview
  if (sent.isOneOff !== undefined) changes.isOneOff = previous.isOneOff
  if (sent.note !== undefined) changes.note = previous.note ?? ''
  if (
    previous.kind === 'transfer' &&
    (sent.counterpartAccountId !== undefined || kindMovedBy(edit))
  ) {
    changes.counterpartAccountId = previous.counterpartAccountId
  }
  return changes
}

/** The shares, prepaid term, cadence and envelope of an edit, put back. */
function undoOptions(previous: DraftRow, edit: EditBody): EditBody {
  const undo: EditBody = {}
  const by = sharedByOf(previous)
  if (by !== 'hand') {
    if (edit.shares || edit.changes?.justForMe !== undefined) {
      undo.shares = { shares: [] }
      undo.changes = { justForMe: by === 'mine' }
    }
  } else if (edit.shares) {
    undo.shares = {
      shares: previous.shares
        .filter(
          (s) =>
            s.direction === shareDirectionOf(previous.amountCents) &&
            s.splitId === null,
        )
        .map((s) => ({ contactId: s.contactId, amountCents: s.amountCents })),
    }
  }
  if (edit.prepaidTermMonths !== undefined) {
    undo.prepaidTermMonths = previous.prepaidTermMonths
  }
  if (edit.recurringCadence !== undefined) {
    undo.recurringCadence = followedCadence(previous)
  }
  if (edit.envelope !== undefined) {
    undo.envelope = previous.envelopeId
      ? {
          envelopeId: previous.envelopeId,
          ...(previous.envelopeAmountCents
            ? { amountCents: previous.envelopeAmountCents }
            : {}),
        }
      : null
  }
  return undo
}

/**
 * The save that puts `previous` back after `edit` saved it as `saved`
 * (« Annuler » of its toast), or null when it cannot be undone: the bank
 * values put back, or a prepaid item declared from it (the item made, not
 * only its payment).
 */
export function undoBody(
  previous: DraftRow,
  edit: EditBody,
  saved: DraftRow,
): EditBody | null {
  if (cannotUndo(previous, edit)) return null
  const undo: EditBody = {}
  if (edit.manual) undo.manual = undoManual(previous, edit.manual)
  const changes = undoChanges(previous, edit)
  if (Object.keys(changes).length > 0) undo.changes = changes

  // A category for the whole ended its split: split it again.
  if (
    edit.split !== undefined ||
    (previous.splits.length > 0 && kindMovedBy(edit))
  ) {
    undo.split =
      previous.splits.length > 0 ? { parts: splitParts(previous) } : null
  }
  const { changes: sharing, ...options } = undoOptions(previous, edit)
  Object.assign(undo, options)
  if (sharing) undo.changes = { ...undo.changes, ...sharing }

  if (edit.repayments) {
    const repayments = repaymentUndo(previous, edit.repayments, saved)
    if (repayments === null) return null
    undo.repayments = repayments
  }
  return undo
}
