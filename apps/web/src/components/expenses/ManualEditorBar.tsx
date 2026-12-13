import { SheetBar } from '@capi/ui'
import type { RefObject } from 'react'
import type { useManualFields, useManualFlow } from './manual-editor-state'
import {
  ADD_DETOUR_TITLES,
  isAddDetour,
  sheetTitle,
  STEP_NAMES,
  STEPS,
} from './manual-steps'
import type { Step } from './manual-steps'
import { ManualStepsBar } from './ManualSheetBar'
import type { ManualStepsView } from './ManualSteps'

/**
 * The steps shown: all four, but a bank row's amount and day are the
 * bank's (#398), so it has only « Catégorie » and « Options »: nothing
 * greyed out on the line that would look like a step to open. › waits for
 * a category, and on the details for what blocks them.
 */
function stepsOf(at: {
  bank: boolean
  step: Step
  categoryChosen: boolean
  detailsBlocked: boolean
}) {
  const shownSteps: readonly Step[] = at.bank ? ['category', 'options'] : STEPS
  const nextDisabled =
    (at.step === 'category' && !at.categoryChosen) ||
    (at.step === 'details' && at.detailsBlocked)
  return { shownSteps, categoryChosen: at.categoryChosen, nextDisabled }
}

/** The bar of a screen: its title, and ‹ back to the step it came from. */
function DetourBar({
  detour,
  title,
  adding,
  stepRef,
  onBack,
}: {
  detour: string
  /** The title of an edit's option screen. */
  title: string
  adding: boolean
  stepRef: RefObject<HTMLHeadingElement | null>
  onBack: () => void
}) {
  return (
    <SheetBar
      titleRef={stepRef}
      title={adding && isAddDetour(detour) ? ADD_DETOUR_TITLES[detour] : title}
      onBack={onBack}
      backLabel={
        detour === 'payer' ? 'Retour aux détails' : 'Retour aux options'
      }
    />
  )
}

/**
 * The top bar of `ManualTransactionSheet`: on a screen, its title and ‹
 * back; else the steps (#398), ‹ and › while adding, ✓ on the last step
 * (an edit saves from any step).
 */
export function ManualEditorBar<TDetour extends string>({
  manual,
  flow,
  view,
  bar,
}: {
  manual: ReturnType<typeof useManualFields>
  flow: ReturnType<typeof useManualFlow<TDetour>>
  view: ManualStepsView
  bar: {
    stepRef: RefObject<HTMLHeadingElement | null>
    /** The title of an edit's option screen. */
    detourTitle: string
    /** The details can't move on (the card's cap, no « Vers »). */
    detailsBlocked: boolean
    saveDisabled: boolean
    loading: boolean
  }
}) {
  const { kind, categoryId } = manual.fields
  const { step, setStep, detour, setDetour } = flow
  const { item, split, amountError, amountText, allowNoCategory } = view
  const editing = item !== undefined
  const bank = item !== undefined && !item.manual
  if (detour) {
    return (
      <DetourBar
        detour={detour}
        title={bar.detourTitle}
        adding={!editing}
        stepRef={bar.stepRef}
        onBack={() => setDetour(null)}
      />
    )
  }
  const { shownSteps, categoryChosen, nextDisabled } = stepsOf({
    bank,
    step,
    categoryChosen: Boolean(categoryId) || allowNoCategory,
    detailsBlocked: bar.detailsBlocked,
  })
  const stepIndex = shownSteps.indexOf(step)
  // Adding: › on every step, ✓ « Ajouter » on the last one only.
  const saves = editing || step === 'options'
  return (
    <ManualStepsBar
      stepRef={bar.stepRef}
      title={sheetTitle(kind, { editing, bank })}
      step={step}
      shownSteps={shownSteps}
      onSelect={(key) => {
        flow.setQuickFile(false)
        setStep(key)
      }}
      amountLabel={
        amountError === null && !bank ? amountText : STEP_NAMES.amount
      }
      split={split}
      category={view.chosenCategory ?? null}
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
        loading: saves && bar.loading,
        disabled: saves ? bar.saveDisabled : nextDisabled,
      }}
    />
  )
}
