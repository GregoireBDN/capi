import { PanelCorners, SheetBar, SheetHiddenBar } from '@capi/ui'
import { ChevronDownIcon } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import { ContactAvatar } from '#/components/owed'
import type { useManualFields, useManualFlow } from './manual-editor-state'
import {
  ADD_DETOUR_TITLES,
  isAddDetour,
  sheetTitle,
  STEP_NAMES,
} from './manual-steps'
import type { Step } from './manual-steps'
import { useKindSwitch } from './ManualKindSwitch'
import { ManualStepsBar } from './ManualSheetBar'
import type { ManualStepsView } from './ManualSteps'
import type { Person } from '@capi/shared/shares'

/** The title of an edit's screens (#1246). */
const EDIT_TITLES: Record<Step, string> = {
  ...STEP_NAMES,
  details: 'Jour et compte',
}

/** Adding (#1231): the category is chosen under the amount, one step. */
const ADDING_STEPS: readonly Step[] = ['amount', 'details', 'options']

/**
 * Adding's three steps (#1231, the owner's « A »): « Toutes les catégories »
 * opens the categories as part of the first. › waits for a category (under
 * the amount only greyed: it opens them all), and on the details for what
 * blocks them. An edit has none (#1246).
 */
function stepsOf(at: {
  step: Step
  categoryChosen: boolean
  /** Adding, under the amount: no shortcut tapped yet (#1231). */
  shortcutAwaited: boolean
  detailsBlocked: boolean
}) {
  const shownSteps = ADDING_STEPS
  const nextDisabled =
    (at.step === 'category' && !at.categoryChosen) ||
    (at.step === 'details' && at.detailsBlocked)
  const waiting = at.step === 'amount' && at.shortcutAwaited
  return {
    shownSteps,
    categoryChosen: at.categoryChosen,
    nextDisabled,
    waiting,
  }
}

/**
 * « Camille a payé » as the title of every step (#1270): their face and a
 * plain title, no pill; a tap changes who.
 */
function PayerTitle({ payer, onOpen }: { payer: Person; onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-label={`${payer.name} a payé, changer`}
      onClick={onOpen}
      className="focus-visible:ring-ring/50 flex h-[44px] max-w-full min-w-0 items-center gap-[10px] rounded-full pr-2 text-[17px] font-semibold outline-none focus-visible:ring-[3px]"
    >
      <ContactAvatar name={payer.name} className="size-[36px]" />
      <span className="flex min-w-0 gap-[0.25em] whitespace-nowrap">
        <span className="truncate">{payer.name}</span> a payé
      </span>
      <ChevronDownIcon
        aria-hidden
        className="text-muted-foreground size-[18px] shrink-0"
      />
    </button>
  )
}

/** The steps' title, or who paid when someone else did (#1270). */
function titleOf(at: {
  payer: Person | null
  /** Still an expense someone else can have paid. */
  canShare: boolean
  onPayer: () => void
  /** The « + »'s switch, on the amount. */
  kindSwitch: ReactNode | undefined
  title: string
}) {
  const { payer } = at
  if (!payer || !at.canShare)
    return { title: at.title, titleControl: at.kindSwitch }
  return {
    title: 'Payé pour moi',
    titleControl: <PayerTitle payer={payer} onOpen={at.onPayer} />,
  }
}

/** Who paid is asked before the amount (#1270): nothing to go back to. */
const payerAwaited = (flow: { step: Step; payer: Person | null }) =>
  flow.step === 'amount' && flow.payer === null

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
  /** None while who paid is still asked first (#1270). */
  onBack: (() => void) | undefined
}) {
  const shown =
    adding && isAddDetour(detour) ? ADD_DETOUR_TITLES[detour] : title
  // « Ma part » is on its own card (#1691), under its own ‹.
  if (detour === 'mine')
    return <SheetHiddenBar titleRef={stepRef} title={shown} />
  return (
    <SheetBar
      titleRef={stepRef}
      title={shown}
      onBack={onBack}
      backLabel={detour === 'payer' ? 'Retour' : 'Retour aux options'}
    />
  )
}

/**
 * An edit's bar (#1246, the owner's « A · Trois cartes »): no steps, its
 * title and ‹ back to the overview from the amount, category, day or account.
 * The overview's card says what it is (#1917): ✕ alone, still over it.
 */
function EditBar({
  title,
  step,
  stepRef,
  onBack,
}: {
  title: string
  step: Step
  stepRef: RefObject<HTMLHeadingElement | null>
  onBack: () => void
}) {
  if (step === 'options')
    return (
      <>
        <SheetHiddenBar titleRef={stepRef} title={title} />
        <div className="relative z-20 mx-4 translate-y-4">
          <PanelCorners />
        </div>
      </>
    )
  return (
    <SheetBar
      titleRef={stepRef}
      title={EDIT_TITLES[step]}
      onBack={onBack}
      backLabel="Retour à l’opération"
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
  }
}) {
  const { categoryId } = manual.fields
  const { step, setStep, detour, setDetour } = flow
  const { item, split, amountError, amountText, allowNoCategory } = view
  const editing = item !== undefined
  const kindSwitch = useKindSwitch({
    adding: !editing,
    step,
    fields: manual.fields,
    onChange: view.on.changeKind,
  })
  const bank = item !== undefined && !item.manual
  if (detour) {
    return (
      <DetourBar
        detour={detour}
        title={bar.detourTitle}
        adding={!editing}
        stepRef={bar.stepRef}
        onBack={payerAwaited(flow) ? undefined : () => setDetour(null)}
      />
    )
  }
  if (editing) {
    return (
      <EditBar
        title={sheetTitle(manual.fields, { editing, bank, step })}
        step={step}
        stepRef={bar.stepRef}
        onBack={() => setStep('options')}
      />
    )
  }
  const { shownSteps, categoryChosen, nextDisabled, waiting } = stepsOf({
    step,
    categoryChosen: Boolean(categoryId) || allowNoCategory,
    shortcutAwaited:
      view.shortcuts.list.length + view.shortcuts.sections.length > 0 &&
      !view.categoryKnown,
    detailsBlocked: bar.detailsBlocked,
  })
  // « Toutes les catégories » (adding): they belong to the first step.
  const shownStep = shownSteps.includes(step) ? step : 'amount'
  const stepIndex = shownSteps.indexOf(shownStep)
  // › on every step, ✓ « Ajouter » on the last one only.
  const saves = step === 'options'
  return (
    <ManualStepsBar
      stepRef={bar.stepRef}
      {...titleOf({
        payer: flow.payer,
        canShare: view.canShare,
        onPayer: () => setDetour('payer'),
        kindSwitch,
        title: sheetTitle(manual.fields, { editing, bank, step }),
      })}
      step={shownStep}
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
        stepIndex > 0 || step !== shownStep
          ? () =>
              setStep(step === shownStep ? shownSteps[stepIndex - 1] : 'amount')
          : undefined
      }
      action={{
        saves,
        editing,
        loading: saves && view.save.loading,
        disabled: saves ? view.save.disabled : nextDisabled,
        waiting,
      }}
    />
  )
}
