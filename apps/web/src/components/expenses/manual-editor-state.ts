import { useEffect, useRef, useState } from 'react'
import type {
  MoneyDirection,
  TransactionDto,
  TransactionKind,
} from '#/api/types.gen'
import { useRepeat } from '#/components/owed'
import { centsToInput } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import type { PendingFields } from '#/lib/offline/queue'
import { openingStep } from './manual-steps'
import { defaultDirection } from '@capi/shared/manual-entry'
import type { AddDetour, Step } from './manual-steps'
import { EMPTY_SHARE } from '@capi/shared/shares'
import type { Person, ShareDraft } from '@capi/shared/shares'

/**
 * The state of `ManualTransactionSheet`, reset on every opening: its
 * fields (the four steps) and where the editor stands (step, screen, who
 * paid or shares it, the receipt).
 */

/** The fields of the four steps, as the editor holds them. */
export type ManualFields = {
  kind: TransactionKind
  direction: MoneyDirection
  amount: string
  categoryId: string
  date: string
  label: string
  accountId: string
  isOneOff: boolean
  needsReview: boolean
  note: string
}

/** An entry kept on the phone (#1294), as the editor opens it. */
function fieldsOfPending(pending: PendingFields): ManualFields {
  return {
    kind: pending.kind,
    direction: pending.direction,
    amount: centsToInput(pending.amountCents),
    categoryId: pending.categoryId ?? '',
    date: pending.bookingDate,
    label: pending.label ?? '',
    accountId: pending.accountId,
    isOneOff: pending.isOneOff,
    needsReview: false,
    note: pending.note ?? '',
  }
}

/** The fields of a new operation (an envelope's « + »: its category). */
export function addingFields(
  kind: TransactionKind,
  initial: {
    categoryId?: string
    accountId?: string
    pending?: PendingFields
  },
): ManualFields {
  if (initial.pending) return fieldsOfPending(initial.pending)
  return {
    kind,
    direction: defaultDirection(kind),
    amount: '',
    categoryId: initial.categoryId ?? '',
    date: currentDay(),
    label: '',
    accountId: initial.accountId ?? '',
    isOneOff: false,
    needsReview: false,
    note: '',
  }
}

/** One state per field, and `reset` to start again from `start`. */
export function useManualFields(initialKind: TransactionKind) {
  const [kind, setKind] = useState<TransactionKind>(initialKind)
  const [direction, setDirection] = useState<MoneyDirection>(
    defaultDirection(initialKind),
  )
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState('')
  const [label, setLabel] = useState('')
  const [accountId, setAccountId] = useState('')
  const [isOneOff, setIsOneOff] = useState(false)
  const [needsReview, setNeedsReview] = useState(false)
  const [note, setNote] = useState('')

  function reset(start: ManualFields) {
    setKind(start.kind)
    setDirection(start.direction)
    setAmount(start.amount)
    setCategoryId(start.categoryId)
    setDate(start.date)
    setLabel(start.label)
    setAccountId(start.accountId)
    setIsOneOff(start.isOneOff)
    setNeedsReview(start.needsReview)
    setNote(start.note)
  }

  const fields: ManualFields = {
    kind,
    direction,
    amount,
    categoryId,
    date,
    label,
    accountId,
    isOneOff,
    needsReview,
    note,
  }
  const setters = {
    setKind,
    setDirection,
    setAmount,
    setCategoryId,
    setDate,
    setLabel,
    setAccountId,
    setIsOneOff,
    setNeedsReview,
    setNote,
  }
  return { fields, ...setters, reset }
}

/** What adding something else than the owner's own expense holds (#398). */
function useAddState(date: string) {
  /**
   * Adding an expense (#398): who paid when it was not the owner (« Payé
   * pour moi »: he owes his part), else who shares it with him.
   */
  const [payer, setPayer] = useState<Person | null>(null)
  const [share, setShare] = useState<ShareDraft>(EMPTY_SHARE)
  /** « Ma part » of what someone else paid: how many we were, or typed. */
  const [partPeople, setPartPeople] = useState<number | null>(2)
  const [partTyped, setPartTyped] = useState('')
  /** Adding a transfer (#398): the account it goes to (« Vers »). */
  const [toAccountId, setToAccountId] = useState('')
  /** « Chaque mois » (#1027): what someone else paid comes back. */
  const repeat = useRepeat(date)

  function resetAdd(paidBy: Person | null) {
    setPayer(paidBy)
    setShare(EMPTY_SHARE)
    setPartPeople(2)
    setPartTyped('')
    setToAccountId('')
    repeat.reset()
  }

  return {
    payer,
    setPayer,
    share,
    setShare,
    partPeople,
    setPartPeople,
    partTyped,
    setPartTyped,
    toAccountId,
    setToAccountId,
    repeat,
    resetAdd,
  }
}

/** The receipt chosen or taken off (#889), and the one being viewed. */
function useReceiptState() {
  /** A receipt chosen (#889): filed in the vault at ✓, on this operation. */
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  /** ✕ on the operation's receipt: taken off at ✓, kept in the vault. */
  const [detachReceipt, setDetachReceipt] = useState(false)
  const [viewingReceipt, setViewingReceipt] = useState<string | null>(null)

  function resetReceipt() {
    setReceiptFile(null)
    setDetachReceipt(false)
    setViewingReceipt(null)
  }

  return {
    receiptFile,
    setReceiptFile,
    detachReceipt,
    setDetachReceipt,
    viewingReceipt,
    setViewingReceipt,
    resetReceipt,
  }
}

/**
 * Where the editor stands: its step, its screen (`TDetour`: an edit's
 * option screens), its dialogs. `date`: the operation's day.
 */
export function useManualFlow<TDetour extends string>(date: string) {
  const [step, setStep] = useState<Step>('amount')
  /** Adding: the category step was passed (its choice can be recapped). */
  const [categoryPicked, setCategoryPicked] = useState(false)
  /** The day strip's month is open: the details hide their recap. */
  const [pickingDay, setPickingDay] = useState(false)
  // The strip closes its month when the step changes.
  useEffect(() => setPickingDay(false), [step])
  const [detour, setDetour] = useState<TDetour | AddDetour | null>(null)
  /** Opened by « Classer » and still on its categories: a tap saves. */
  const [quickFile, setQuickFile] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  /** « Abandonner les modifications ? », and where to go once dropped. */
  const [discardOpen, setDiscardOpen] = useState(false)
  const afterDiscard = useRef<(() => void) | null>(null)
  const add = useAddState(date)
  const receipt = useReceiptState()

  /** A fresh editor for `item` (none: adding), on every opening. */
  function resetFlow(
    item: TransactionDto | undefined,
    start: {
      onCategory: boolean
      /** Someone else paid (#1270): asked first when not known yet. */
      paidBy?: { person: Person | null }
      pending?: boolean
    },
  ) {
    setDiscardOpen(false)
    afterDiscard.current = null
    setStep(start.pending ? 'options' : openingStep(item, start.onCategory))
    setCategoryPicked(start.pending ?? false)
    setDetour(start.paidBy?.person === null ? 'payer' : null)
    add.resetAdd(start.paidBy?.person ?? null)
    setPickingDay(false)
    setQuickFile(Boolean(item) && start.onCategory)
    receipt.resetReceipt()
    setSubmitted(false)
  }

  const state = {
    step,
    setStep,
    categoryPicked,
    setCategoryPicked,
    pickingDay,
    setPickingDay,
    detour,
    setDetour,
    quickFile,
    setQuickFile,
    submitted,
    setSubmitted,
    confirmOpen,
    setConfirmOpen,
    discardOpen,
    setDiscardOpen,
    afterDiscard,
  }
  return { ...state, ...add, ...receipt, resetFlow }
}

/**
 * Closing or leaving an edit with unsaved changes asks first (#435,
 * « Abandonner les modifications ? »): `discard` is that dialog, which
 * then closes and goes where the user was going.
 */
export function closeGuard(
  flow: Pick<ReturnType<typeof useManualFlow>, 'afterDiscard'> & {
    discardOpen: boolean
    setDiscardOpen: (open: boolean) => void
  },
  guarded: boolean,
  onOpenChange: (open: boolean) => void,
) {
  function ask(go: (() => void) | null) {
    flow.afterDiscard.current = go
    flow.setDiscardOpen(true)
  }
  return {
    /** Closes the editor; with unsaved changes, asks first. */
    requestClose(next: boolean) {
      if (!next && guarded) return ask(null)
      onOpenChange(next)
    },
    /** Leaves for another page; with unsaved changes, asks first. */
    leave(go: () => void) {
      if (guarded) return ask(go)
      onOpenChange(false)
      go()
    },
    discard: {
      open: flow.discardOpen,
      onOpenChange: flow.setDiscardOpen,
      onConfirm: () => {
        const go = flow.afterDiscard.current
        flow.afterDiscard.current = null
        flow.setDiscardOpen(false)
        onOpenChange(false)
        go?.()
      },
    },
  }
}
