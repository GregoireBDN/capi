import {
  CategoryIcon,
  categoryIconComponent,
  cn,
  SheetBar,
  SheetBarAction,
  SheetSteps,
} from '@capi/ui'
import {
  CalendarDaysIcon,
  ChevronRightIcon,
  EuroIcon,
  SlidersHorizontalIcon,
  SplitIcon,
  TagIcon,
} from 'lucide-react'
import type { RefObject } from 'react'
import type { CategoryDto } from '#/api/types.gen'
import { STEP_NAMES } from './manual-steps'
import type { Step } from './manual-steps'

type Category = Pick<CategoryDto, 'name' | 'icon' | 'color'>

/** What the earlier steps chose, at the top of the later ones. */
export function ManualRecap({
  category,
  parts,
}: {
  /** Its category's icon, when one is chosen and not split. */
  category: Category | null
  /** Category, label, who paid, day: those known. */
  parts: readonly (string | null | false | undefined)[]
}) {
  return (
    <p className="text-muted-foreground flex min-w-0 items-center justify-center gap-1.5 text-sm">
      {category && (
        <CategoryIcon icon={category.icon} color={category.color} size="sm" />
      )}
      <span className="truncate">{parts.filter(Boolean).join(' · ')}</span>
    </p>
  )
}

/** The amount above the recap, on the details and options. */
export function ManualRecapBlock({
  amountText,
  invalid,
  children,
}: {
  amountText: string
  invalid: boolean
  children: React.ReactNode
}) {
  return (
    <div className="text-center">
      <p
        className={cn(
          'text-2xl font-semibold tabular-nums',
          invalid && 'text-destructive',
        )}
      >
        {amountText}
      </p>
      {children}
    </div>
  )
}

/** The category step on the line of steps: split, chosen, or to choose. */
function categoryStep(split: boolean, chosen: Category | null) {
  if (split) return { label: 'Répartie', icon: <SplitIcon aria-hidden /> }
  if (!chosen) {
    return { label: STEP_NAMES.category, icon: <TagIcon aria-hidden /> }
  }
  const Glyph = categoryIconComponent(chosen.icon ?? null)
  return {
    label: chosen.name,
    icon: <Glyph aria-hidden />,
    color: chosen.color,
  }
}

interface ManualStepsBarProps {
  stepRef: RefObject<HTMLHeadingElement | null>
  title: string
  /** Adding from the « + » (#1242): the kind switch in the title's place. */
  titleControl?: React.ReactNode
  step: Step
  shownSteps: readonly Step[]
  onSelect: (step: Step) => void
  /** Once typed, the amount itself (as the category says its name). */
  amountLabel: string
  split: boolean
  category: Category | null
  /** The amount is valid: the category opens. */
  amountValid: boolean
  /** A category is chosen (or may stay without): the rest opens. */
  categoryChosen: boolean
  onBack: (() => void) | undefined
  /** ✓ (« Ajouter », « Enregistrer ») or › « Suivant ». */
  action: {
    saves: boolean
    editing: boolean
    loading: boolean
    disabled: boolean
    /**
     * Grey but working (#1231, the owner's « 3 »): adding, no shortcut
     * tapped under the amount; it still opens every category.
     */
    waiting: boolean
  }
}

/** The round bar on top: ✕ or ‹, the steps, › then ✓. */
export function ManualStepsBar(props: ManualStepsBarProps) {
  const { step, shownSteps, action, amountValid } = props
  const laterOpen = props.categoryChosen && amountValid
  const steps = [
    { key: 'amount', label: props.amountLabel, icon: <EuroIcon aria-hidden /> },
    // Once chosen, the category's own icon in its colour; after the
    // amount, so open once it is valid.
    {
      ...categoryStep(props.split, props.category),
      key: 'category',
      disabled: !amountValid,
    },
    {
      key: 'details',
      label: STEP_NAMES.details,
      icon: <CalendarDaysIcon aria-hidden />,
      disabled: !laterOpen,
    },
    {
      key: 'options',
      label: STEP_NAMES.options,
      icon: <SlidersHorizontalIcon aria-hidden />,
      disabled: !laterOpen,
    },
  ].filter((shown) => shownSteps.includes(shown.key as Step))
  const stepIndex = shownSteps.indexOf(step)
  return (
    <SheetBar
      titleRef={props.stepRef}
      title={props.title}
      titleControl={props.titleControl}
      description={`Étape ${stepIndex + 1} sur ${shownSteps.length} : ${STEP_NAMES[step]}`}
      steps={
        <SheetSteps
          current={step}
          onSelect={(key) => props.onSelect(key as Step)}
          steps={steps}
        />
      }
      onBack={props.onBack}
      action={
        <SheetBarAction
          type="submit"
          label={saveLabel(action)}
          icon={
            action.saves ? undefined : (
              <ChevronRightIcon aria-hidden strokeWidth={2.6} />
            )
          }
          loading={action.loading}
          disabled={action.disabled}
          data-waiting={action.waiting || undefined}
          className="data-waiting:bg-muted data-waiting:text-muted-foreground data-waiting:shadow-none"
        />
      }
    />
  )
}

function saveLabel({ saves, editing }: { saves: boolean; editing: boolean }) {
  if (!saves) return 'Suivant'
  return editing ? 'Enregistrer' : 'Ajouter'
}
