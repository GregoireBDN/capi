import type { ComponentProps, ReactNode, RefObject } from 'react'
import type {
  AccountDto,
  CategoryDto,
  TransactionDto,
  TransactionKind,
} from '#/api/types.gen'
import type { CategoryHabit } from '#/components/categories'
import {
  displayLabel,
  KIND_LABELS,
  TRANSACTION_KINDS,
} from '#/components/shared'
import { formatCalendarDate } from '#/lib/money'
import type { manualAccounts, manualShare } from './manual-checks'
import type { useManualFields, useManualFlow } from './manual-editor-state'
import type { useManualLists } from './manual-lists'
import { accountTitleOf, isAddDetour, signHintOf } from './manual-steps'
import { ManualAddDetour } from './ManualAddDetour'
import { ManualAmountStep } from './ManualAmountStep'
import { ManualCategoryStep } from './ManualCategoryStep'
import { ManualDetailsStep } from './ManualDetailsStep'
import { owedText } from '#/components/owed'
import { FormSheetSave } from '#/components/sheets'
import { onOfflinePage } from '#/lib/network-error'
import { ManualEditOverview } from './ManualEditOverview'
import { ManualOptionsStep } from './ManualOptionsStep'
import { ManualRecap, ManualRecapBlock } from './ManualSheetBar'
import type { ManualShortcut } from './manual-shortcuts'
import { ManualShortcuts } from './ManualShortcuts'

/** What the editor worked out, that its steps show. */
export type ManualStepsView = {
  id: string
  today: string
  item: TransactionDto | undefined
  /** The categories of the split, when it is one. */
  split: boolean
  categoryText: string | null
  /** The category is the user's (or the envelope's), never the default. */
  categoryKnown: boolean
  allowNoCategory: boolean
  chosenCategory: CategoryDto | undefined
  suggestedCategoryIds: readonly string[]
  /** Under the amount while adding (#1231): none in an edit. */
  shortcuts: {
    list: readonly ManualShortcut[]
    pick: (shortcut: ManualShortcut) => void
    /** « Toutes les catégories », in the dock. */
    more: () => void
  }
  /** ✓ « Enregistrer » / « Ajouter »: greyed out, or saving. */
  save: { disabled: boolean; loading: boolean }
  contacts: ComponentProps<typeof ManualAddDetour>['contacts']
  fromAccount: AccountDto | undefined
  noAccount: boolean
  canShare: boolean
  sign: string
  amountText: string
  amountRef: RefObject<HTMLInputElement | null>
  amountError: string | null
  showAmountError: boolean
  dateError: string | null
  labelError: string | null
  voucherGauge: ReactNode
  /** A bank row corrected before (#398): « Rétablir » stays offered. */
  legacyCorrected: boolean
  /** Correcting an entry still on the phone (#1294). */
  pending: { onRemove: () => void } | undefined
  restore: ComponentProps<typeof ManualOptionsStep>['restore']
  /** An edit's own options (split, share, repayment…), on « Options ». */
  editRows: ReactNode
  on: {
    chooseCategory: (categoryId: string) => void
    changeKind: (kind: TransactionKind) => void
    pickSuggestion: (habit: CategoryHabit) => void
    amountBlur: (event: React.FocusEvent<HTMLInputElement>) => void
    openSplit: () => void
  }
}

/** What every step of `ManualTransactionSheet` is given. */
type StepProps<TDetour extends string> = {
  manual: ReturnType<typeof useManualFields>
  flow: ReturnType<typeof useManualFlow<TDetour>>
  derived: {
    lists: ReturnType<typeof useManualLists>
    shared: ReturnType<typeof manualShare>
    places: ReturnType<typeof manualAccounts>
    view: ManualStepsView
  }
}

/** What the earlier steps chose, at the top of the later ones. */
function Recap<TDetour extends string>({
  manual,
  derived,
  withDay,
  withPayer = true,
}: Omit<StepProps<TDetour>, 'flow'> & {
  withDay: boolean
  withPayer?: boolean
}) {
  const { view } = derived
  const { otherPayer } = derived.shared
  const { item } = view
  const bank = item !== undefined && !item.manual
  const { date, label } = manual.fields
  return (
    <ManualRecap
      category={view.split ? null : (view.chosenCategory ?? null)}
      parts={[
        view.categoryText,
        bank ? displayLabel(item) : label.trim() || null,
        withPayer && otherPayer ? `payé par ${otherPayer.name}` : null,
        withDay && date ? formatCalendarDate(date) : null,
      ]}
    />
  )
}

/** The recap under the amount, on the details and the options. */
function RecapBlock<TDetour extends string>(
  props: Omit<StepProps<TDetour>, 'flow'> & { withDay: boolean },
) {
  const { view } = props.derived
  return (
    <ManualRecapBlock
      amountText={view.amountText}
      invalid={view.showAmountError}
    >
      <Recap {...props} />
    </ManualRecapBlock>
  )
}

/** Adding's own screens: who paid, who shares it, my part (#398). */
function AddDetourScreen<TDetour extends string>({
  manual,
  flow,
  derived,
}: StepProps<TDetour>) {
  const { detour } = flow
  if (detour === null || !isAddDetour(detour)) return null
  return (
    <ManualAddDetour
      detour={detour}
      contacts={derived.view.contacts}
      totalCents={derived.shared.typedCents}
      myPart={derived.shared.myPart}
      date={manual.fields.date}
      flow={flow}
    />
  )
}

function CategoryStep<TDetour extends string>({
  manual,
  derived,
}: StepProps<TDetour>) {
  const { kind, categoryId, label } = manual.fields
  const { lists, view } = derived
  const { chooseCategory, changeKind, pickSuggestion } = view.on
  return (
    <ManualCategoryStep
      categories={lists.categories.data ?? []}
      categoryId={categoryId}
      onPick={chooseCategory}
      kind={kind}
      editing={view.item !== undefined}
      otherKinds={TRANSACTION_KINDS.filter((other) => other !== kind).map(
        (other) => ({ kind: other, label: KIND_LABELS[other] }),
      )}
      onKindChange={changeKind}
      split={
        view.split
          ? { names: view.categoryText ?? '', onOpen: view.on.openSplit }
          : null
      }
      habits={lists.suggestions.data?.items ?? []}
      habitChosen={label}
      onPickHabit={pickSuggestion}
      preferred={view.suggestedCategoryIds}
      allowNone={view.allowNoCategory}
      tiles={view.item === undefined}
    />
  )
}

function AmountStep<TDetour extends string>(props: StepProps<TDetour>) {
  const { manual, derived } = props
  const { kind, direction, amount } = manual.fields
  const { view } = derived
  const { transferAdd, toAccount } = derived.places
  const { categoryKnown, chosenCategory } = view
  return (
    <ManualAmountStep
      id={view.id}
      // Adding, the category comes after: said once it is chosen (or an
      // envelope's), never the default one.
      recap={
        categoryKnown && <Recap {...props} withDay={false} withPayer={false} />
      }
      amount={amount}
      onAmountChange={manual.setAmount}
      amountRef={view.amountRef}
      direction={direction}
      onToggleDirection={() =>
        manual.setDirection((current) => (current === 'in' ? 'out' : 'in'))
      }
      sign={view.sign}
      transferAdd={transferAdd}
      split={view.split}
      showError={view.showAmountError}
      error={view.amountError}
      signHint={signHintOf({
        kind,
        direction,
        transfer: transferAdd
          ? { from: view.fromAccount?.name, to: toAccount?.name }
          : null,
        categoryName: categoryKnown ? (chosenCategory?.name ?? null) : null,
      })}
      signFixed={derived.shared.paidByOther}
      voucherGauge={view.voucherGauge}
      onBlur={view.on.amountBlur}
      shortcuts={
        view.shortcuts.list.length > 0 && (
          <ManualShortcuts
            shortcuts={view.shortcuts.list}
            chosen={
              view.categoryKnown
                ? {
                    categoryId: manual.fields.categoryId,
                    label: manual.fields.label,
                  }
                : null
            }
            missing={props.flow.submitted && !view.categoryKnown}
            onPick={view.shortcuts.pick}
            onMore={view.shortcuts.more}
          />
        )
      }
    />
  )
}

function DetailsStep<TDetour extends string>(props: StepProps<TDetour>) {
  const { manual, flow, derived } = props
  const { kind, date, accountId } = manual.fields
  const { submitted, payer, setPayer, toAccountId, setToAccountId } = flow
  const { view, places } = derived
  const { transferAdd } = places
  const { canShare } = view
  const { item } = view
  const bank = item !== undefined && !item.manual
  // « Quelqu’un a payé pour moi » (#359): a contact paid, no account of the owner's.
  const paidBy = item?.paidByContactName ?? null
  return (
    <ManualDetailsStep
      id={view.id}
      recap={<RecapBlock {...props} withDay={false} />}
      date={date}
      onDateChange={manual.setDate}
      today={view.today}
      dateError={submitted ? view.dateError : null}
      pickingDay={flow.pickingDay}
      onPickingDayChange={flow.setPickingDay}
      voucherGauge={view.voucherGauge}
      account={{
        title: accountTitleOf(kind, { canShare, transferAdd }),
        fixed: bank || paidBy ? { paidBy, item } : null,
        accounts: derived.lists.accounts.data ?? [],
        choices: places.accountChoices,
        // Someone else paid: none of the owner's accounts.
        value: derived.shared.paidByOther ? '' : accountId,
        onChange: (next) => {
          manual.setAccountId(next)
          setPayer(null)
          if (next === toAccountId) setToAccountId('')
        },
        payer: canShare
          ? { person: payer, onOpen: () => flow.setDetour('payer') }
          : null,
        transferTo: transferAdd
          ? {
              choices: places.toChoices,
              value: toAccountId,
              onChange: setToAccountId,
              showError: submitted && !toAccountId,
            }
          : null,
        none: view.noAccount,
      }}
    />
  )
}

/** The receipt chosen, kept or taken off (#889); none for a transfer. */
function receiptOf<TDetour extends string>({
  flow,
  derived,
}: StepProps<TDetour>): ComponentProps<typeof ManualOptionsStep>['receipt'] {
  if (derived.places.transferAdd) return null
  const { receiptFile } = flow
  return {
    savedId: derived.view.item?.receiptId ?? null,
    file: receiptFile,
    detached: flow.detachReceipt,
    onPick: (file) => {
      flow.setReceiptFile(file)
      flow.setDetachReceipt(false)
    },
    onRemove: () => {
      if (receiptFile) flow.setReceiptFile(null)
      else flow.setDetachReceipt(true)
    },
    onOpen: flow.setViewingReceipt,
  }
}

/** « Partage » (#398): who paid, or who shares it, while adding. */
function shareOf<TDetour extends string>({
  flow,
  derived,
}: StepProps<TDetour>): ComponentProps<typeof ManualOptionsStep>['share'] {
  if (!derived.view.canShare) return null
  const { otherPayer, myPart, sharing, sharedNames } = derived.shared
  return {
    paidBy: otherPayer && {
      name: otherPayer.name,
      part: owedText(myPart, flow.repeat.monthly),
    },
    sharedNames: sharing ? sharedNames : null,
    invalid: derived.shared.shareError,
    showError: flow.submitted,
    onOpen: flow.setDetour,
  }
}

/** An edit's top (#1246): the amount, then category, day and account. */
function EditOverview<TDetour extends string>({
  manual,
  flow,
  derived,
}: StepProps<TDetour>) {
  const { view } = derived
  const { item, fromAccount } = view
  const paidBy = item?.paidByContactName ?? null
  let account: ComponentProps<typeof ManualEditOverview>['account'] =
    fromAccount ? { name: fromAccount.name, type: fromAccount.type } : null
  if (!account && paidBy) account = { name: `Payé par ${paidBy}`, type: null }
  return (
    <ManualEditOverview
      amountText={view.amountText}
      invalid={view.showAmountError}
      bank={item !== undefined && !item.manual}
      category={view.split ? null : (view.chosenCategory ?? null)}
      categoryText={view.categoryText}
      split={view.split}
      date={manual.fields.date}
      account={account}
      onOpen={(step) => {
        flow.setQuickFile(false)
        flow.setStep(step)
      }}
    />
  )
}

function OptionsStep<TDetour extends string>(props: StepProps<TDetour>) {
  const { manual, flow, derived } = props
  const { label, isOneOff, needsReview, note } = manual.fields
  const { view } = derived
  const { item } = view
  const editing = item !== undefined
  const bank = item !== undefined && !item.manual
  // « Chaque mois » (#1027) keeps its label only: Capi writes each debt.
  const monthly = derived.shared.paidByOther && flow.repeat.monthly
  return (
    <ManualOptionsStep
      id={view.id}
      recap={
        editing ? (
          <EditOverview {...props} />
        ) : (
          <RecapBlock {...props} withDay />
        )
      }
      bankLocked={bank && !view.legacyCorrected}
      receipt={onOfflinePage() || monthly ? null : receiptOf(props)}
      label={{
        id: view.id,
        bankLabel: bank ? item.rawLabel : null,
        label,
        onChange: manual.setLabel,
        error: flow.submitted ? view.labelError : null,
        placeholder: 'Libellé',
      }}
      restore={view.restore}
      share={shareOf(props)}
      editRows={view.editRows}
      monthly={monthly}
      settings={{
        isOneOff,
        onOneOffChange: manual.setIsOneOff,
        needsReview: editing
          ? { checked: needsReview, onChange: manual.setNeedsReview }
          : null,
      }}
      note={note}
      onNoteChange={manual.setNote}
      onDelete={
        item?.manual
          ? () => flow.setConfirmOpen(true)
          : (view.pending?.onRemove ?? null)
      }
    />
  )
}

/**
 * The four steps of `ManualTransactionSheet` (#398), and adding's own
 * screens (who paid, who shares it, my part).
 */
export function ManualSteps<TDetour extends string>(props: StepProps<TDetour>) {
  const { detour, step } = props.flow
  if (detour !== null) {
    return props.derived.view.item ? null : <AddDetourScreen {...props} />
  }
  const editing = props.derived.view.item !== undefined
  let screen = <OptionsStep {...props} />
  if (step === 'category') screen = <CategoryStep {...props} />
  else if (step === 'amount') screen = <AmountStep {...props} />
  else if (step === 'details') screen = <DetailsStep {...props} />
  if (!editing) return screen
  // An edit (#1246): one « Enregistrer » under every screen.
  return (
    <>
      {screen}
      <FormSheetSave {...props.derived.view.save} />
    </>
  )
}
