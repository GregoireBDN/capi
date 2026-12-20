import { FieldError } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { TransactionDto } from '#/api/types.gen'
import { expenseAmountError } from '#/components/amount'
import { useShareContacts, shareValid } from '#/components/owed'
import { displayLabel } from '#/components/shared'
import {
  detourTitle,
  EditDetourScreen,
  EditOptionRows,
} from '#/components/transactions/edit-options'
import type { EditDetour } from '#/components/transactions/edit-options'
import {
  draftSplitError,
  editBody,
  editDraftOf,
  fieldsOf,
  signedCents,
} from '#/components/transactions/edit-draft'
import type {
  EditDraft,
  EditFields,
} from '#/components/transactions/edit-draft'
import { splitTransaction } from '#/components/transactions/edits'
import { transactionKeys } from '#/components/transactions/queries'
import { currentDay } from '#/lib/calendar'
import {
  afterManualExpenseChanged,
  createManualExpense,
  deleteManualExpense,
} from './queries'
import {
  manualBody,
  manualExpenseErrorMessage,
} from '#/components/transactions'
import type { TransactionEditorProps } from '#/components/transactions'
import { useShareable } from './shareable'
import { undoToast } from './manual-create'
import { dateErrorOf, isAddDetour } from './manual-steps'
import {
  addingFields,
  closeGuard,
  useManualFields,
  useManualFlow,
} from './manual-editor-state'
import { useManualLists } from './manual-lists'
import { ManualSheetFrame } from './ManualSheetFrame'
import { ManualSteps } from './ManualSteps'
import { ManualEditorBar } from './ManualEditorBar'
import { categoryTextOf, manualChoices } from './manual-choices'
import { manualShortcutFlow } from './manual-shortcuts'
import { useManualKeys } from './manual-keys'
import type { ManualStepsView } from './ManualSteps'
import { fileReceiptOf, useCreateManual } from './manual-writes'
import {
  manualAccounts,
  manualAdding,
  manualShare,
  useManualDefaults,
  useVoucherDay,
} from './manual-checks'

/** The fields of the four steps, as the editor holds them. */
type Fields = EditFields

/**
 * Adds a transaction, or edits one, in the same four steps (#398, the
 * owner's direction): « Catégorie » (the kind tiles and the categories,
 * #396), « Montant », « Détails » (the day on a strip, the account), then
 * « Options » (the label, « Partage », one-off, the note). Adding moves on
 * with « Suivant » and adds on the last step; an envelope starts at the
 * amount.
 *
 * An edit opens on « Options », every step a tap away. Its « Options »
 * also hold what only an existing transaction has (split, share,
 * repayment, prepaid, its transfer's other account, « À revoir »), each on
 * its own screen. Everything edits one draft (#435): nothing is saved until
 * ✓ « Enregistrer » (greyed out until something changed) sends it all at
 * once, applied all or nothing, with « Annuler » in its toast; a line under
 * the bar says the changes are not saved, and ✕ asks before dropping them.
 * A bank row keeps the bank's amount, day, label and account (#398; one
 * corrected before can get them back, « Rétablir »); one entered by hand is
 * edited in full and can be deleted. The import of the bank export
 * replaces a manual entry with the matching bank row.
 *
 * On phones a page of its own (#385): the round bar on top (✕ or ‹, the
 * steps, › then ✓), the amount typed with the phone's decimal keyboard.
 * Elsewhere a dialog: the amount is typed in its field, Enter moves on,
 * then saves.
 */
export function ManualTransactionSheet({
  open,
  onOpenChange,
  initialCategoryId,
  initialKind = 'expense',
  initialAccountId,
  suggestedCategoryIds = [],
  item,
  actions,
  startOnCategory = false,
  startSharing = false,
}: TransactionEditorProps) {
  const queryClient = useQueryClient()
  const id = useId()
  const editing = item !== undefined
  const bank = item !== undefined && !item.manual
  /** An edit's options (#435): changed here, saved with ✓ only. */
  const [draft, setDraft] = useState<EditDraft | null>(null)
  const [initialDraft, setInitialDraft] = useState<EditDraft | null>(null)
  const split = (draft?.splits.length ?? 0) > 0
  // « Quelqu’un a payé pour moi » (#359): a contact paid, no account of the owner's.
  const paidBy = item?.paidByContactName ?? null

  const manual = useManualFields(initialKind)
  const { kind, direction, amount, categoryId, date, label, accountId } =
    manual.fields
  const { setAmount, setCategoryId, setAccountId } = manual
  const flow = useManualFlow<EditDetour>()
  const { step, setStep, detour, setDetour, submitted, setSubmitted } = flow
  const { payer, share, partPeople, partTyped } = flow
  const { toAccountId, receiptFile, detachReceipt } = flow
  /** The fields as the edit opened: what ✓ compares with. */
  const [was, setWas] = useState<Fields | null>(null)
  const today = currentDay()
  // Adding an expense: the people it can be shared with, or who paid it.
  const contacts = useShareContacts(open && !editing)
  const lists = useManualLists({ open, kind, item, suggestedCategoryIds })
  const { categories, accounts, defaultCategoryId, cashAccounts } = lists
  // Fresh form on every opening.
  useEffect(() => {
    if (!open) return
    const start: Fields = item
      ? fieldsOf(item)
      : addingFields(initialKind, {
          categoryId: initialCategoryId,
          accountId: initialAccountId,
        })
    setWas(item ? start : null)
    const options = item ? editDraftOf(item) : null
    setDraft(options)
    setInitialDraft(options)
    manual.reset(start)
    flow.resetFlow(item, { onCategory: startOnCategory, sharing: startSharing })
    // Only on opening: an edit applied by a detour must not reset the form.
  }, [open])

  // Paid for someone (#710): its options open on who shares it, once.
  useEffect(() => {
    if (step !== 'options' || !flow.shareOnOptions.current) return
    flow.shareOnOptions.current = false
    if (kind === 'expense' && payer === null) setDetour('share')
    // Only when the step changes: a later return to the options stays there.
  }, [step])

  useManualDefaults({
    active: open && !editing,
    kind,
    defaultCategoryId,
    cashAccounts,
    set: { categoryId: setCategoryId, accountId: setAccountId },
  })

  const fileAtOnce =
    item && actions && was && flow.quickFile
      ? (next: string) => {
          if (next !== was.categoryId) {
            actions.onChange(
              next ? { categoryId: next } : { categoryId: null, kind },
            )
          }
          onOpenChange(false)
        }
      : null
  const choices = manualChoices({
    manual,
    flow,
    lists,
    context: { editing, fileAtOnce },
  })
  const { allowNoCategory, chosenCategory, changeKind } = choices
  const { pickSuggestion, chooseCategory } = choices

  // Adding (#1231): the category a tap away, under the amount.
  const at = { editing, envelope: Boolean(initialCategoryId) }
  const shortcutFlow = manualShortcutFlow({ manual, flow, lists, choices, at })
  const keys = useManualKeys({
    open,
    at: { step, detour, split },
    amount: { set: setAmount, error: expenseAmountError(amount) },
    moveOn: shortcutFlow.moveOn,
  })
  const { focusStep, onKeyDown, onAmountBlur } = keys
  const { amountRef, stepRef, formRef, lastTap } = keys.refs

  const places = manualAccounts({
    fields: manual.fields,
    accounts: accounts.data ?? [],
    cashAccounts,
    toAccountId,
    editing,
    categorySlug: chosenCategory?.slug,
  })
  const { chosenAccount, transferAdd, toAccount } = places
  const fromAccount = chosenAccount
  const amountError = expenseAmountError(amount)
  const dateError = dateErrorOf(date, today)
  const canShare = useShareable(editing, kind, direction)
  const part = { people: partPeople, typed: partTyped }
  const shared = manualShare({ amount, canShare, payer, share, part })
  const { typedCents, paidByOther, sharing, shareError, sharedNames } = shared
  const { voucherDay, voucherOver, voucherGauge } = useVoucherDay({
    open,
    fields: manual.fields,
    account: chosenAccount,
    context: { item, today, typedCents },
  })
  const labelError =
    !bank && !categoryId && label.trim() === ''
      ? 'Sans catégorie, indiquez un libellé'
      : null

  const adding = manualAdding({ fields: manual.fields, shared, places, flow })

  const create = useCreateManual({
    adding,
    names: { from: fromAccount?.name, to: toAccount?.name, sharedNames },
    owed: paidByOther || sharing,
    // The receipt on the operation just added (#889); refused, the
    // operation stays and the toast says so.
    afterAdd: async (transactionId) => {
      if (receiptFile && !transferAdd) await fileReceipt(transactionId)
    },
    onClose: () => onOpenChange(false),
    onCapped: () => void voucherDay.refetch(),
  })

  const remove = useMutation({
    mutationFn: () => deleteManualExpense(item!.id),
    onSuccess: async () => {
      const previous = item!
      undoToast(queryClient, 'Opération supprimée', async () => {
        // Back with a new id, and its split if it had one.
        const created = await createManualExpense(manualBody(previous))
        if (previous.splits.length > 0) {
          await splitTransaction(created.id, previous.splits)
        }
      })
      flow.setConfirmOpen(false)
      onOpenChange(false)
      await afterManualExpenseChanged(queryClient)
    },
    onError: (error) => toast.error(manualExpenseErrorMessage(error)),
  })

  const fields: Fields = manual.fields
  /** What ✓ sends (#435): only what changed, nothing when nothing did. */
  const body =
    item && was && draft && initialDraft
      ? editBody({ item, was, fields, initial: initialDraft, draft })
      : {}
  // A receipt chosen or taken off is a change too (#889).
  const receiptChanged =
    receiptFile !== null || (detachReceipt && item?.receiptId != null)
  const dirty = Object.keys(body).length > 0 || receiptChanged
  const [saving, setSaving] = useState(false)
  /**
   * The transaction as the draft has it (#435): what the options' screens
   * show (its kind, amount, day and account as edited).
   */
  const preview: TransactionDto | undefined =
    item && draft
      ? {
          ...item,
          kind,
          amountCents: signedCents(fields) ?? item.amountCents,
          bookingDate: date || item.bookingDate,
          accountId: paidBy ? item.accountId : accountId || item.accountId,
        }
      : undefined
  // Shared while editing (#359): every part positive, the owner's too.
  const editShareError =
    preview !== undefined &&
    draft !== null &&
    draft.share.people.length > 0 &&
    preview.kind === 'expense' &&
    preview.amountCents < 0 &&
    !split &&
    !shareValid(draft.share, -preview.amountCents)
  // A split started in the draft that does not add up yet (#435).
  const editSplitError =
    preview !== undefined && draft !== null
      ? draftSplitError(
          draft.splits,
          preview.amountCents,
          categories.data ?? [],
        )
      : null

  const guard = closeGuard(flow, editing && dirty, onOpenChange)
  const { requestClose, leave } = guard

  /** ✓ of an edit: the whole draft at once, through the row's actions. */
  async function saveEdit() {
    if (!item || !actions || !dirty) return
    setSaving(true)
    // The receipt first (#889): refused, nothing else is saved.
    if (receiptFile && !(await fileReceipt(item.id))) {
      setSaving(false)
      return
    }
    const edit =
      detachReceipt && !receiptFile && item.receiptId
        ? { ...body, detachReceipt: true as const }
        : body
    const saved =
      Object.keys(edit).length > 0 ? await actions.onSave(edit) : true
    if (receiptFile && Object.keys(edit).length === 0) {
      toast.success('Justificatif rangé dans le coffre')
    }
    setSaving(false)
    if (saved) onOpenChange(false)
  }

  /** Files the receipt chosen on `transactionId` (#889); false when refused. */
  async function fileReceipt(transactionId: string): Promise<boolean> {
    if (!receiptFile) return true
    // Its operation's name, so Documents lists it by what it was.
    const title = (item ? displayLabel(item) : label.trim()) || 'Justificatif'
    const transactionsKey = transactionKeys.all
    const receipt = { file: receiptFile, title, transactionsKey }
    return fileReceiptOf(queryClient, receipt, transactionId)
  }

  const formError =
    amountError ??
    dateError ??
    labelError ??
    (voucherOver ? 'over' : null) ??
    (!bank && !paidBy && !paidByOther && !accountId ? 'account' : null) ??
    (shareError || editShareError ? 'share' : null) ??
    (editSplitError ? 'split' : null) ??
    (transferAdd && !toAccountId ? 'to' : null)

  /** « Suivant » on a step of adding, before the last one. */
  function nextStep() {
    if (step === 'amount') {
      if (amountError) setSubmitted(true)
      else setStep(shortcutFlow.afterAmount)
    } else if (step === 'category') {
      if (categoryId || allowNoCategory) {
        flow.setCategoryPicked(true)
        setStep('details')
      }
      // « Suivant » from the details to the options (the owner's request):
      // only the last step adds.
    } else if (dateError || (transferAdd && !toAccountId)) {
      setSubmitted(true)
    } else {
      setStep('options')
    }
  }

  // "Suivant" (and Enter) moves on; the last step adds, back
  // to the first step that still lacks something. An edit saves anywhere.
  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (detour) return
    if (!editing && step !== 'options') return nextStep()
    setSubmitted(true)
    if (amountError) return setStep('amount')
    if (kind === 'expense' && !categoryId && !editing)
      return setStep('category')
    if (dateError) return setStep('details')
    if (labelError) return setStep('options')
    if (shareError || editShareError) {
      setDetour(null)
      return setStep('options')
    }
    // Its screen says what is wrong.
    if (editSplitError) return setDetour('split')
    if (formError) return
    if (editing) {
      if (dirty) void saveEdit()
      return
    }
    create.mutate()
  }

  const showAmountError = submitted && amountError !== null
  const noAccount = accounts.isSuccess && cashAccounts.length === 0
  const sign = direction === 'in' ? '+' : '−'
  /**
   * The category is the user's (or the envelope's): adding, the default
   * one is never said before its step (the amount comes first).
   */
  const categoryKnown =
    editing || Boolean(initialCategoryId) || flow.categoryPicked
  const categoryText = categoryTextOf({
    splits: split ? draft!.splits : null,
    categories: categories.data ?? [],
    chosen: chosenCategory,
    allowNoCategory,
  })
  const amountText = transferAdd
    ? `${amount || '0'} €`
    : `${sign} ${amount || '0'} €`
  // ✓ is greyed out only for what it can't show (the card's cap is shown in
  // place, a missing account or category is chosen on its step); any other
  // error takes the user to its step on ✓.
  const saveDisabled = editing
    ? !dirty || voucherOver || saving
    : (kind === 'expense' && !categoryId) ||
      voucherOver ||
      (!accountId && !paidByOther)

  /**
   * A bank row keeps the bank's amount and day (#398): its « Montant » and
   * « Détails » steps are greyed out, the recap says both. One corrected
   * before keeps « Rétablir les valeurs de la banque » in its options.
   */
  const legacyCorrected =
    bank &&
    (item.originalAmountCents !== null || item.originalBookingDate !== null)

  /**
   * A screen of adding (who paid, who shares it, my part) or of an edit's
   * options: both have a « share », told apart by what the sheet does.
   */
  const addDetour = detour !== null && !editing && isAddDetour(detour)
  const stepsView: ManualStepsView = {
    id,
    today,
    item,
    split,
    categoryText,
    categoryKnown,
    allowNoCategory,
    chosenCategory,
    suggestedCategoryIds,
    shortcuts: shortcutFlow.view,
    contacts: contacts.data ?? [],
    fromAccount,
    noAccount,
    canShare,
    sign,
    amountText,
    amountRef,
    amountError,
    showAmountError,
    dateError,
    labelError,
    voucherGauge,
    legacyCorrected,
    restore:
      legacyCorrected && draft
        ? {
            item,
            restoreBank: draft.restoreBank,
            onToggle: () =>
              setDraft({ ...draft, restoreBank: !draft.restoreBank }),
          }
        : null,
    editRows: item && preview && draft && (
      <div className="space-y-2">
        <p className="text-muted-foreground px-1 text-xs font-semibold tracking-wide uppercase">
          Cette opération
        </p>
        <EditOptionRows
          item={preview}
          saved={item}
          draft={draft}
          onOpen={setDetour}
          onLeave={leave}
        />
        {submitted && editShareError && (
          <FieldError>Les parts dépassent la dépense.</FieldError>
        )}
      </div>
    ),
    on: {
      chooseCategory,
      changeKind,
      pickSuggestion,
      amountBlur: onAmountBlur,
      openSplit: () => setDetour('split'),
    },
  }

  const bar = (
    <ManualEditorBar
      manual={manual}
      flow={flow}
      view={stepsView}
      bar={{
        stepRef,
        detourTitle:
          detour && !addDetour
            ? detourTitle(detour as EditDetour, preview ?? item!)
            : '',
        // Over the card's cap: the gauge says why (#298).
        detailsBlocked: voucherOver || (transferAdd && !toAccountId),
        saveDisabled,
        loading: create.isPending || saving,
      }}
    />
  )

  const form = (
    <form
      ref={formRef}
      noValidate
      onSubmit={submit}
      className="flex min-h-0 flex-1 flex-col"
    >
      {bar}
      {editing && dirty && (
        // Said on every step and screen until ✓ or ✕ (#435).
        <p
          role="status"
          className="text-muted-foreground flex shrink-0 items-center justify-center gap-1.5 px-4 py-1.5 text-[13px]"
        >
          <span
            aria-hidden
            className="size-[8px] shrink-0 rounded-full bg-amber-500"
          />
          Modifications non enregistrées
        </p>
      )}

      {detour && !addDetour && item && preview && draft && (
        <div
          data-sheet-scroll=""
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-3 pb-6"
        >
          <EditDetourScreen
            detour={detour as EditDetour}
            item={preview}
            saved={item}
            categories={categories.data ?? []}
            draft={draft}
            initial={initialDraft ?? draft}
            showErrors={submitted}
            onDraftChange={setDraft}
            onDone={() => setDetour(null)}
          />
        </div>
      )}

      <ManualSteps
        manual={manual}
        flow={flow}
        derived={{ lists, shared, places, view: stepsView }}
      />
    </form>
  )

  return (
    <ManualSheetFrame
      open={open}
      onOpenChange={requestClose}
      onKeyDown={onKeyDown}
      lastTap={lastTap}
      focusStep={focusStep}
      discard={editing ? guard.discard : null}
      removal={
        item?.manual
          ? {
              item,
              open: flow.confirmOpen,
              onOpenChange: flow.setConfirmOpen,
              loading: remove.isPending,
              onConfirm: () => remove.mutate(),
            }
          : null
      }
      viewingReceipt={flow.viewingReceipt}
      onCloseReceipt={() => flow.setViewingReceipt(null)}
    >
      {form}
    </ManualSheetFrame>
  )
}
