import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  FieldError,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type {
  MoneyDirection,
  TransactionDto,
  TransactionKind,
} from '#/api/types.gen'
import { parseEurosToCents } from '#/components/budget'
import type { CategoryHabit } from '#/components/categories'
import {
  myPartCents,
  afterOwedChanged,
  contactsQuery,
  owedErrorMessage,
  EMPTY_SHARE,
  shareValid,
} from '#/components/owed'
import type { Person, ShareDraft } from '#/components/owed'
import {
  displayLabel,
  KIND_LABELS,
  TRANSACTION_KINDS,
} from '#/components/transactions/labels'
import {
  detourTitle,
  EditDetourScreen,
  EditOptionRows,
} from '#/components/transactions/edit-options'
import type {
  EditDetour,
  TransactionEditActions,
} from '#/components/transactions/edit-options'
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
import {
  ReceiptViewer,
  documentErrorMessage,
  documentKeys,
  fileDocument,
} from '#/components/documents'
import { isTextEntry } from '#/lib/text-entry'
import { currentDay } from '#/lib/calendar'
import { pickableCategories } from '#/lib/categories'
import { formatCalendarDate, formatCents } from '#/lib/money'
import {
  accountsQuery,
  ApiRequestError,
  categoriesQuery,
  isTransactional,
} from '#/lib/queries'
import {
  afterManualExpenseChanged,
  createManualExpense,
  deleteManualExpense,
  manualBody,
  manualExpenseErrorMessage,
  manualSuggestionsQuery,
  voucherDayQuery,
} from './queries'
import { amountKeyOf, pressAmountKey } from './amount-entry'
import type { AmountKey } from './amount-entry'
import { VoucherDayGauge } from './manual-fields'
import { addManual, announceAdded, undoToast } from './manual-create'
import type { ManualAdd } from './manual-create'
import {
  accountTitleOf,
  ADD_DETOUR_TITLES,
  dateErrorOf,
  defaultDirection,
  expenseAmountError,
  isAddDetour,
  MEAL_VOUCHER_CATEGORY_SLUG,
  MEAL_VOUCHER_DAILY_CAP_CENTS,
  openingStep,
  sheetTitle,
  signHintOf,
  STEP_NAMES,
  STEPS,
  TAP_BLUR_MS,
  voucherFitsCategory,
  voucherWhenOf,
} from './manual-steps'
import type { AddDetour, Step } from './manual-steps'
import { ManualAddDetour } from './ManualAddDetour'
import { ManualAmountStep } from './ManualAmountStep'
import { ManualCategoryStep } from './ManualCategoryStep'
import { ManualDetailsStep } from './ManualDetailsStep'
import { ManualOptionsStep } from './ManualOptionsStep'
import { ManualRecap, ManualRecapBlock, ManualStepsBar } from './ManualSheetBar'

/** The fields of the four steps, as the editor holds them. */
type Fields = EditFields

interface ManualTransactionSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Category preselected when adding (e.g. the envelope tapped). */
  initialCategoryId?: string
  /** Kind preselected when adding (default: expense). */
  initialKind?: TransactionKind
  /** Account preselected when adding (default: the first checking one). */
  initialAccountId?: string
  /** Categories listed first (the envelopes followed this month). */
  suggestedCategoryIds?: readonly string[]
  /**
   * The transaction to edit, a bank row or one entered by hand; absent
   * when adding one. Needs `actions`.
   */
  item?: TransactionDto
  /** What an edit applies, bound to `item` by its row. */
  actions?: TransactionEditActions
  /**
   * « Classer » (#322): an edit opens on « Catégorie » and a tap saves it.
   * Without it, an edit opens on « Options », or on « Catégorie » for a
   * transaction without one.
   */
  startOnCategory?: boolean
  /**
   * Adding an expense paid for someone (the « + » sheet's « J’ai payé pour
   * quelqu’un », #710): once its options are reached, « J’ai payé pour
   * quelqu’un » opens by itself.
   */
  startSharing?: boolean
}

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
}: ManualTransactionSheetProps) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const id = useId()
  const categories = useQuery({ ...categoriesQuery, enabled: open })
  const accounts = useQuery({ ...accountsQuery, enabled: open })
  const editing = item !== undefined
  const bank = item !== undefined && !item.manual
  /** An edit's options (#435): changed here, saved with ✓ only. */
  const [draft, setDraft] = useState<EditDraft | null>(null)
  const [initialDraft, setInitialDraft] = useState<EditDraft | null>(null)
  const split = (draft?.splits.length ?? 0) > 0
  /** « Abandonner les modifications ? », and where to go once dropped. */
  const [discardOpen, setDiscardOpen] = useState(false)
  const afterDiscard = useRef<(() => void) | null>(null)
  // « Quelqu’un a payé pour moi » (#359): a contact paid, no account of the owner's.
  const paidBy = item?.paidByContactName ?? null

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
  const [submitted, setSubmitted] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [step, setStep] = useState<Step>('amount')
  /** Adding: the category step was passed (its choice can be recapped). */
  const [categoryPicked, setCategoryPicked] = useState(false)
  /** The day strip's month is open: the details hide their recap. */
  const [pickingDay, setPickingDay] = useState(false)
  // The strip closes its month when the step changes.
  useEffect(() => setPickingDay(false), [step])
  const [detour, setDetour] = useState<EditDetour | AddDetour | null>(null)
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
  /** « J’ai payé pour quelqu’un » still to open on reaching the options. */
  const shareOnOptions = useRef(false)
  /** Opened by « Classer » and still on its categories: a tap saves. */
  const [quickFile, setQuickFile] = useState(false)
  /** A receipt chosen (#889): filed in the vault at ✓, on this operation. */
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  /** ✕ on the operation's receipt: taken off at ✓, kept in the vault. */
  const [detachReceipt, setDetachReceipt] = useState(false)
  const [viewingReceipt, setViewingReceipt] = useState<string | null>(null)
  /** The fields as the edit opened: what ✓ compares with. */
  const [was, setWas] = useState<Fields | null>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const stepRef = useRef<HTMLHeadingElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  /** The last tap in the sheet: a blur it caused is not a keyboard's ✓. */
  const lastTap = useRef<{ target: Element; at: number } | null>(null)
  const today = currentDay()
  // Adding an expense: the people it can be shared with, or who paid it.
  const contacts = useQuery({
    ...contactsQuery(),
    enabled: open && !editing,
  })
  const suggestions = useQuery({
    ...manualSuggestionsQuery(kind),
    enabled: open,
  })

  const kindCategories = useMemo(() => {
    const all = pickableCategories(
      categories.data ?? [],
      item?.categoryId,
    ).filter((category) => category.kind === kind)
    // The envelopes first, then the kind's most used, then by name.
    const ordered = [
      ...suggestedCategoryIds,
      ...(suggestions.data?.categoryIds ?? []),
    ]
    const rank = (categoryKey: string) => {
      const index = ordered.indexOf(categoryKey)
      return index === -1 ? ordered.length : index
    }
    return [...all].sort(
      (a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name, 'fr'),
    )
  }, [
    categories.data,
    item?.categoryId,
    suggestedCategoryIds,
    suggestions.data?.categoryIds,
    kind,
  ])

  // A new expense gets the category most used for the kind (else the first
  // listed), once the most used are known or failed to load.
  const defaultCategoryId = useMemo(() => {
    if (suggestions.isPending || kindCategories.length === 0) return null
    const mostUsed = suggestions.data?.categoryIds.find((categoryKey) =>
      kindCategories.some((category) => category.id === categoryKey),
    )
    return mostUsed ?? kindCategories[0].id
  }, [suggestions.isPending, suggestions.data, kindCategories])

  const cashAccounts = useMemo(
    () =>
      (accounts.data ?? []).filter(
        (account) =>
          isTransactional(account) &&
          (!account.archivedAt || account.id === item?.accountId),
      ),
    [accounts.data, item?.accountId],
  )

  // Fresh form on every opening.
  useEffect(() => {
    if (!open) return
    const start: Fields = item
      ? fieldsOf(item)
      : {
          kind: initialKind,
          direction: defaultDirection(initialKind),
          amount: '',
          categoryId: initialCategoryId ?? '',
          date: currentDay(),
          label: '',
          accountId: initialAccountId ?? '',
          isOneOff: false,
          needsReview: false,
          note: '',
        }
    setWas(item ? start : null)
    const options = item ? editDraftOf(item) : null
    setDraft(options)
    setInitialDraft(options)
    setDiscardOpen(false)
    afterDiscard.current = null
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
    setStep(openingStep(item, startOnCategory))
    setCategoryPicked(false)
    setDetour(null)
    setPayer(null)
    setShare(EMPTY_SHARE)
    setPartPeople(2)
    setPartTyped('')
    setToAccountId('')
    shareOnOptions.current = !item && startSharing
    setPickingDay(false)
    setQuickFile(Boolean(item) && startOnCategory)
    setReceiptFile(null)
    setDetachReceipt(false)
    setViewingReceipt(null)
    setSubmitted(false)
    // Only on opening: an edit applied by a detour must not reset the form.
  }, [open])

  // Paid for someone (#710): its options open on who shares it, once.
  useEffect(() => {
    if (step !== 'options' || !shareOnOptions.current) return
    shareOnOptions.current = false
    if (kind === 'expense' && payer === null) setDetour('share')
    // Only when the step changes: a later return to the options stays there.
  }, [step])

  // A new expense needs a category: the most used one by default.
  // Other kinds may stay without one (the review queue). Functional updates:
  // the reset above may have set a value in the same commit, which must win.
  useEffect(() => {
    if (!open || editing || kind !== 'expense' || defaultCategoryId === null)
      return
    setCategoryId((current) => current || defaultCategoryId)
  }, [open, editing, kind, defaultCategoryId])
  useEffect(() => {
    if (!open || editing || cashAccounts.length === 0) return
    const preferred =
      cashAccounts.find((account) => account.type === 'checking') ??
      cashAccounts[0]
    setAccountId((current) => current || preferred.id)
  }, [open, editing, cashAccounts])

  function changeKind(next: TransactionKind) {
    setKind(next)
    // An edit keeps its sign (a bank row's is the bank's).
    if (!editing) setDirection(defaultDirection(next))
    // A category of another kind no longer fits.
    setCategoryId((current) =>
      categories.data?.find((category) => category.id === current)?.kind ===
      next
        ? current
        : '',
    )
  }

  // A new expense needs a category; other kinds may go to the review
  // queue, and an edit may leave its category (« Sans catégorie, à revoir »).
  const allowNoCategory = kind !== 'expense' || editing

  const categoryOf = (categoryKey: string) =>
    kindCategories.find((category) => category.id === categoryKey)

  // The meal-voucher card (#298): its credit goes on it at once, and the
  // categories it pays offer it.
  const voucherAccounts = cashAccounts.filter(
    (account) => account.type === 'meal_voucher' && !account.archivedAt,
  )
  function chooseAccountFor(categoryKey: string) {
    if (editing || voucherAccounts.length === 0) return
    if (categoryOf(categoryKey)?.slug === MEAL_VOUCHER_CATEGORY_SLUG) {
      setAccountId(voucherAccounts[0].id)
    }
  }

  // A usual label fills its category too, and moves on to the details when
  // that leaves a category (or the kind may go without one).
  function pickSuggestion(habit: CategoryHabit) {
    setLabel(habit.label)
    const usual =
      habit.categoryId &&
      kindCategories.some((category) => category.id === habit.categoryId)
        ? habit.categoryId
        : null
    if (usual) {
      setCategoryId(usual)
      chooseAccountFor(usual)
    }
    if (usual || categoryId || allowNoCategory) {
      setCategoryPicked(true)
      setStep('details')
    }
  }

  /**
   * After the amount: its category, unless an envelope already said it
   * (the envelope's category is the point of adding from it).
   */
  const afterAmount: Step =
    initialCategoryId && !editing ? 'details' : 'category'

  const chosenAccount = cashAccounts.find((option) => option.id === accountId)
  const chosenCategory = categoryOf(categoryId)
  // The card only where it pays (or already chosen).
  const voucherFits = voucherFitsCategory(kind, chosenCategory?.slug)
  const accountChoices = cashAccounts.filter(
    (account) =>
      account.type !== 'meal_voucher' ||
      account.id === accountId ||
      voucherFits,
  )

  const amountError = expenseAmountError(amount)
  const dateError = dateErrorOf(date, today)
  // A payment with the card (#298): what it can still pay that day under
  // the 25 € cap (the day's other payments counted, this one's previous
  // version left out), shown while the amount is typed and refused over it.
  const onVoucher =
    chosenAccount?.type === 'meal_voucher' &&
    kind === 'expense' &&
    direction === 'out'
  const voucherDayKey = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today
  const voucherDay = useQuery({
    ...voucherDayQuery(accountId, voucherDayKey),
    enabled: open && onVoucher,
  })
  const voucherPaid = (voucherDay.data ?? [])
    .filter((payment) => payment.id !== item?.id)
    .reduce((total, payment) => total + payment.cents, 0)
  const voucherLeft = Math.max(0, MEAL_VOUCHER_DAILY_CAP_CENTS - voucherPaid)
  const typedCents = parseEurosToCents(amount) ?? 0
  // Sharing while adding (#398): only an expense paid out.
  const canShare = !editing && kind === 'expense' && direction === 'out'
  const paidByOther = canShare && payer !== null
  const sharing = canShare && !paidByOther && share.people.length > 0
  const myPart = myPartCents(typedCents, partPeople, partTyped)
  const shareError = paidByOther
    ? myPart <= 0 || myPart > typedCents
    : sharing && !shareValid(share, typedCents)
  // A transfer between the owner's accounts (#398, the owner's request):
  // « Depuis » one of his cash accounts, « Vers » any other open one.
  const transferAdd = !editing && kind === 'transfer'
  const toChoices = (accounts.data ?? []).filter(
    (account) =>
      !account.archivedAt &&
      account.type !== 'crypto' &&
      account.type !== 'meal_voucher' &&
      account.id !== accountId,
  )
  const toAccount = toChoices.find((account) => account.id === toAccountId)
  const fromAccount = cashAccounts.find((account) => account.id === accountId)
  /** Who shares it, said on its row (« Camille, Sam »). */
  const sharedNames = share.people.map((person) => person.name).join(', ')
  // Over what is left: « Ajouter » is greyed out and the gauge says why.
  const voucherOver = onVoucher && typedCents > voucherLeft
  const voucherGauge = onVoucher && voucherDay.isSuccess && (
    <VoucherDayGauge
      capCents={MEAL_VOUCHER_DAILY_CAP_CENTS}
      paidCents={voucherPaid}
      amountCents={typedCents}
      when={voucherWhenOf(voucherDayKey, today)}
    />
  )
  const labelError =
    !bank && !categoryId && label.trim() === ''
      ? 'Sans catégorie, indiquez un libellé'
      : null

  /** What « Ajouter » adds. */
  const adding: ManualAdd = {
    amountCents: typedCents,
    kind,
    direction,
    categoryId,
    date,
    label,
    accountId,
    isOneOff,
    note,
    paidBy: paidByOther ? { payer, partCents: myPart } : null,
    transferTo: transferAdd
      ? {
          accountId: toAccountId,
          transactional: toAccount !== undefined && isTransactional(toAccount),
        }
      : null,
    share: sharing ? share : null,
  }

  const create = useMutation({
    mutationFn: () => addManual(adding),
    onSuccess: async (added) => {
      // The receipt on the operation just added (#889); refused, the
      // operation stays and the toast says so.
      if (receiptFile && !transferAdd) await fileReceipt(added.saved.id)
      onOpenChange(false)
      announceAdded(
        queryClient,
        { add: adding, added },
        { from: fromAccount?.name, to: toAccount?.name, sharedNames },
      )
      await afterManualExpenseChanged(queryClient)
      if (paidByOther || sharing) await afterOwedChanged(queryClient)
    },
    onError: (error) => {
      // Over the card's daily cap (another payment of the day entered
      // elsewhere): refreshed, the day's total shows the error in place.
      if (
        error instanceof ApiRequestError &&
        error.apiMessage?.includes('capped at 25')
      ) {
        void voucherDay.refetch()
        return
      }
      toast.error(
        paidByOther || sharing
          ? owedErrorMessage(error)
          : manualExpenseErrorMessage(error),
      )
    },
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
      setConfirmOpen(false)
      onOpenChange(false)
      await afterManualExpenseChanged(queryClient)
    },
    onError: (error) => toast.error(manualExpenseErrorMessage(error)),
  })

  const fields: Fields = {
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

  /** Closes the editor; with unsaved changes, asks first (#435). */
  function requestClose(next: boolean) {
    if (!next && editing && dirty) {
      afterDiscard.current = null
      setDiscardOpen(true)
      return
    }
    onOpenChange(next)
  }

  /** Leaves for another page; with unsaved changes, asks first. */
  function leave(go: () => void) {
    if (editing && dirty) {
      afterDiscard.current = go
      setDiscardOpen(true)
      return
    }
    onOpenChange(false)
    go()
  }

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
    try {
      await fileDocument({
        file: receiptFile,
        kind: 'receipt',
        // Its operation's name, so Documents lists it by what it was.
        title: (
          (item ? displayLabel(item) : label.trim()) || 'Justificatif'
        ).slice(0, 120),
        transactionId,
      })
    } catch (error) {
      toast.error(documentErrorMessage(error), {
        description: 'Justificatif non rangé.',
      })
      return false
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: transactionKeys.all }),
      queryClient.invalidateQueries({ queryKey: documentKeys.vault }),
    ])
    return true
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
      else setStep(afterAmount)
    } else if (step === 'category') {
      if (categoryId || allowNoCategory) {
        setCategoryPicked(true)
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
  const categoryKnown = editing || Boolean(initialCategoryId) || categoryPicked
  const categoryText = split
    ? [
        ...new Set(
          draft!.splits.map(
            (part) =>
              categories.data?.find(
                (category) => category.id === part.categoryId,
              )?.name ?? '…',
          ),
        ),
      ].join(', ')
    : (chosenCategory?.name ?? (allowNoCategory ? 'Sans catégorie' : null))
  const amountText = transferAdd
    ? `${amount || '0'} €`
    : `${sign} ${amount || '0'} €`
  /**
   * The steps shown: all four, but a bank row's amount and day are the
   * bank's (#398), so it has only « Catégorie » and « Options »: nothing
   * greyed out on the line that would look like a step to open.
   */
  const shownSteps: readonly Step[] = bank ? ['category', 'options'] : STEPS
  const stepIndex = shownSteps.indexOf(step)
  const categoryChosen = Boolean(categoryId) || allowNoCategory

  // Each step starts on its heading (read out by screen readers), the
  // amount step on its field, so typing goes straight to it.
  function focusStep() {
    if (step === 'amount' && !split) {
      amountRef.current?.focus({ preventScroll: true })
    } else {
      stepRef.current?.focus({ preventScroll: true })
    }
  }
  // On a step change, right in the commit that shows it: a later frame
  // could take the focus from a field the user already taps or types in.
  // The opening is focused by the sheet or dialog (its content mounts a
  // render later).
  useEffect(() => {
    if (!open) return
    focusStep()
  }, [open, step, detour])

  function press(key: AmountKey) {
    setAmount((current) => pressAmountKey(current, key))
  }

  function chooseCategory(next: string) {
    // « Classer » (#322): the category is the whole edit, saved at once.
    if (item && actions && was && quickFile) {
      if (next !== was.categoryId) {
        actions.onChange(
          next ? { categoryId: next } : { categoryId: null, kind },
        )
      }
      onOpenChange(false)
      return
    }
    setCategoryId(next)
    chooseAccountFor(next)
    setCategoryPicked(true)
    // Adding moves on; an edit goes back to its options.
    setStep(editing ? 'options' : 'details')
  }

  // On the amount step, digits typed anywhere go to the amount; Enter moves
  // on (or saves); never while typing in a field.
  function onKeyDown(event: React.KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target as Element
    if (isTextEntry(target) || target instanceof HTMLSelectElement) return
    const key = step === 'amount' && !split ? amountKeyOf(event.key) : null
    if (key) {
      event.preventDefault()
      press(key)
    } else if (
      event.key === 'Enter' &&
      !(target instanceof HTMLButtonElement)
    ) {
      event.preventDefault()
      formRef.current?.requestSubmit()
    }
  }

  // A phone's decimal keyboard has no Enter: closing it (its ✓) with a
  // valid amount moves on to the details, as Enter does on a computer. Not
  // when the keyboard closes for a tap on a button (‹, ›, a step, ✕), nor
  // in an edit.
  function onAmountBlur(event: React.FocusEvent<HTMLInputElement>) {
    if (!isMobile || editing) return
    const tap = lastTap.current
    const tappedControl =
      tap !== null &&
      tap.target !== event.currentTarget &&
      performance.now() - tap.at < TAP_BLUR_MS &&
      tap.target.closest(
        'button, a, input, textarea, select, [role="button"]',
      ) !== null
    if (tappedControl || amountError) return
    setStep(afterAmount)
  }

  const nextDisabled =
    (step === 'category' && !categoryChosen) ||
    // Over the card's cap: the gauge says why (#298).
    (step === 'details' && (voucherOver || (transferAdd && !toAccountId)))
  // ✓ is greyed out only for what it can't show (the card's cap is shown in
  // place, a missing account or category is chosen on its step); any other
  // error takes the user to its step on ✓.
  const saveDisabled = editing
    ? !dirty || voucherOver || saving
    : (kind === 'expense' && !categoryId) ||
      voucherOver ||
      (!accountId && !paidByOther)
  // Adding: › on every step, ✓ « Ajouter » on the last one only.
  const saves = editing || step === 'options'

  /** What the earlier steps chose, at the top of the later ones. */
  const recap = (withDay: boolean) => (
    <ManualRecap
      category={split ? null : (chosenCategory ?? null)}
      parts={[
        categoryText,
        bank ? displayLabel(item) : label.trim() || null,
        paidByOther ? `payé par ${payer.name}` : null,
        withDay && date ? formatCalendarDate(date) : null,
      ]}
    />
  )
  const recapBlock = (withDay: boolean) => (
    <ManualRecapBlock amountText={amountText} invalid={showAmountError}>
      {recap(withDay)}
    </ManualRecapBlock>
  )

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
  const bar = detour ? (
    <SheetBar
      titleRef={stepRef}
      title={
        addDetour
          ? ADD_DETOUR_TITLES[detour]
          : detourTitle(detour as EditDetour, preview ?? item!)
      }
      onBack={() => setDetour(null)}
      backLabel={
        detour === 'payer' ? 'Retour aux détails' : 'Retour aux options'
      }
    />
  ) : (
    <ManualStepsBar
      stepRef={stepRef}
      title={sheetTitle(kind, { editing, bank })}
      step={step}
      shownSteps={shownSteps}
      onSelect={(key) => {
        setQuickFile(false)
        setStep(key)
      }}
      amountLabel={
        amountError === null && !bank ? amountText : STEP_NAMES.amount
      }
      split={split}
      category={chosenCategory ?? null}
      amountValid={amountError === null}
      categoryChosen={categoryChosen}
      onBack={
        !editing && stepIndex > 0
          ? () => setStep(shownSteps[stepIndex - 1])
          : undefined
      }
      action={{
        saves,
        editing,
        loading: saves && (create.isPending || saving),
        disabled: saves ? saveDisabled : nextDisabled,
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

      {addDetour && (
        <ManualAddDetour
          detour={detour}
          contacts={contacts.data ?? []}
          totalCents={typedCents}
          payer={payer}
          onPayer={(person) => {
            setPayer(person)
            setDetour(null)
          }}
          share={share}
          onShareChange={setShare}
          part={{
            people: partPeople,
            onPeopleChange: setPartPeople,
            typed: partTyped,
            onTypedChange: setPartTyped,
            cents: myPart,
          }}
        />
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

      {!detour && step === 'category' && (
        <ManualCategoryStep
          categories={categories.data ?? []}
          categoryId={categoryId}
          onPick={chooseCategory}
          kind={kind}
          editing={editing}
          otherKinds={TRANSACTION_KINDS.filter((other) => other !== kind).map(
            (other) => ({ kind: other, label: KIND_LABELS[other] }),
          )}
          onKindChange={changeKind}
          split={
            split
              ? { names: categoryText ?? '', onOpen: () => setDetour('split') }
              : null
          }
          habits={suggestions.data?.items ?? []}
          habitChosen={label}
          onPickHabit={pickSuggestion}
          preferred={suggestedCategoryIds}
          allowNone={allowNoCategory}
        />
      )}

      {!detour && step === 'amount' && (
        <ManualAmountStep
          id={id}
          // Adding, the category comes after: said once it is chosen (or
          // an envelope's), never the default one.
          recap={categoryKnown && recap(false)}
          amount={amount}
          onAmountChange={setAmount}
          amountRef={amountRef}
          direction={direction}
          onToggleDirection={() =>
            setDirection((current) => (current === 'in' ? 'out' : 'in'))
          }
          sign={sign}
          transferAdd={transferAdd}
          split={split}
          showError={showAmountError}
          error={amountError}
          signHint={signHintOf({
            kind,
            direction,
            transfer: transferAdd
              ? { from: fromAccount?.name, to: toAccount?.name }
              : null,
            categoryName: categoryKnown ? (chosenCategory?.name ?? null) : null,
          })}
          payerName={paidByOther ? payer.name : null}
          voucherGauge={voucherGauge}
          onBlur={onAmountBlur}
        />
      )}

      {!detour && step === 'details' && (
        <ManualDetailsStep
          id={id}
          recap={recapBlock(false)}
          date={date}
          onDateChange={setDate}
          today={today}
          dateError={submitted ? dateError : null}
          pickingDay={pickingDay}
          onPickingDayChange={setPickingDay}
          voucherGauge={voucherGauge}
          account={{
            title: accountTitleOf(kind, { canShare, transferAdd }),
            fixed: bank || paidBy ? { paidBy, item } : null,
            accounts: accounts.data ?? [],
            choices: accountChoices,
            // Someone else paid: none of the owner's accounts.
            value: paidByOther ? '' : accountId,
            onChange: (next) => {
              setAccountId(next)
              setPayer(null)
              if (next === toAccountId) setToAccountId('')
            },
            payer: canShare
              ? { person: payer, onOpen: () => setDetour('payer') }
              : null,
            transferTo: transferAdd
              ? {
                  choices: toChoices,
                  value: toAccountId,
                  onChange: setToAccountId,
                  showError: submitted && !toAccountId,
                }
              : null,
            none: noAccount,
          }}
        />
      )}

      {!detour && step === 'options' && (
        <ManualOptionsStep
          id={id}
          recap={recapBlock(true)}
          bankLocked={bank && !legacyCorrected}
          receipt={
            transferAdd
              ? null
              : {
                  savedId: item?.receiptId ?? null,
                  file: receiptFile,
                  detached: detachReceipt,
                  onPick: (file) => {
                    setReceiptFile(file)
                    setDetachReceipt(false)
                  },
                  onRemove: () => {
                    if (receiptFile) setReceiptFile(null)
                    else setDetachReceipt(true)
                  },
                  onOpen: setViewingReceipt,
                }
          }
          label={{
            id,
            bankLabel: bank ? item.rawLabel : null,
            label,
            onChange: setLabel,
            error: submitted ? labelError : null,
            placeholder: categoryId ? 'Facultatif' : 'Par ex. « ciné »',
          }}
          restore={
            legacyCorrected && draft
              ? {
                  item,
                  restoreBank: draft.restoreBank,
                  onToggle: () =>
                    setDraft({ ...draft, restoreBank: !draft.restoreBank }),
                }
              : null
          }
          share={
            canShare
              ? {
                  paidBy: paidByOther
                    ? { name: payer.name, partCents: myPart }
                    : null,
                  sharedNames: sharing ? sharedNames : null,
                  invalid: shareError,
                  showError: submitted,
                  onOpen: setDetour,
                }
              : null
          }
          editRows={
            item &&
            preview &&
            draft && (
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
            )
          }
          settings={{
            isOneOff,
            onOneOffChange: setIsOneOff,
            needsReview: editing
              ? { checked: needsReview, onChange: setNeedsReview }
              : null,
          }}
          note={note}
          onNoteChange={setNote}
          onDelete={item?.manual ? () => setConfirmOpen(true) : null}
        />
      )}
    </form>
  )

  return (
    <>
      {isMobile ? (
        <Sheet open={open} onOpenChange={requestClose}>
          <SheetContent
            side="screen"
            onKeyDown={onKeyDown}
            onPointerDownCapture={(event) => {
              if (event.target instanceof Element)
                lastTap.current = {
                  target: event.target,
                  at: performance.now(),
                }
            }}
            onOpenAutoFocus={(event) => {
              // The step's heading, or the amount when it opens there (an
              // envelope's « + »): the keyboard comes up at once.
              event.preventDefault()
              focusStep()
            }}
          >
            {form}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={open} onOpenChange={requestClose}>
          <DialogContent
            className="flex h-[min(34rem,calc(100svh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
            onKeyDown={onKeyDown}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              focusStep()
            }}
          >
            {form}
          </DialogContent>
        </Dialog>
      )}
      {editing && (
        <ConfirmDialog
          open={discardOpen}
          onOpenChange={setDiscardOpen}
          title="Abandonner les modifications ?"
          description="Ce que vous avez changé n’est pas enregistré : l’opération reste comme avant."
          confirmLabel="Abandonner"
          cancelLabel="Continuer"
          variant="danger"
          onConfirm={() => {
            const go = afterDiscard.current
            afterDiscard.current = null
            setDiscardOpen(false)
            onOpenChange(false)
            go?.()
          }}
        />
      )}
      {item?.manual && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Supprimer cette opération ?"
          description={`${formatCents(item.amountCents)} saisis à la main le ${formatCalendarDate(item.bookingDate)}. Vous pourrez annuler juste après.`}
          confirmLabel="Supprimer"
          variant="danger"
          loading={remove.isPending}
          onConfirm={() => remove.mutate()}
        />
      )}
      <ReceiptViewer
        id={viewingReceipt}
        onOpenChange={(next) => {
          if (!next) setViewingReceipt(null)
        }}
      />
    </>
  )
}
