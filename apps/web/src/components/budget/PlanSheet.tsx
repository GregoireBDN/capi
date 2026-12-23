import {
  CategoryIcon,
  ConfirmDialog,
  FieldError,
  SETTING_GROUP_CLASS,
  SettingDisc,
  SettingRow,
  SettingSwitchRow,
  useIsMobile,
} from '@capi/ui'
import { useNavigate } from '@tanstack/react-router'
import {
  CalendarIcon,
  ListIcon,
  PinIcon,
  StickyNoteIcon,
  Trash2Icon,
} from 'lucide-react'
import { useId, useState } from 'react'
import type { CategoryDto } from '#/api/types.gen'
import { targetError } from '@capi/shared/amounts'
import { CategoryPicker } from '#/components/categories'
import { AmountStepper } from '#/components/envelopes'
import { MonthPickerPanel } from '#/components/month'
import { HalfFormSheet, SheetScroll } from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import {
  currentMonth,
  formatShortMonth,
  shiftMonth,
} from '@capi/shared/calendar'
import { ROUTES } from '#/lib/routes'
import { usePlanDraft, usePlanMutations } from './plan-form'
import type { Plan, PlanCategory, PlanDraft, PlanPage } from './plan-form'

const NOTE_MAX = 500
/** How far ahead a new amount can start. */
const MONTHS_AHEAD = 12

/** The words and the step of each kind of plan. */
const KIND = {
  expense: {
    add: 'Nouveau budget',
    amount: 'Objectif par mois',
    stepCents: 10_00,
    stopName: 'Supprimer ce budget',
    confirm: 'Supprimer le budget',
    ask: (name: string) => `Supprimer le budget ${name}\u00a0?`,
    gone: 'Plus d’objectif',
  },
  income: {
    add: 'Nouveau revenu prévu',
    amount: 'Prévu par mois',
    stepCents: 50_00,
    stopName: 'Supprimer ce revenu prévu',
    confirm: 'Supprimer',
    ask: (name: string) => `Supprimer le revenu prévu ${name}\u00a0?`,
    gone: 'Plus de revenu prévu',
  },
} as const

interface PlanSheetProps {
  /** null, the panel is closed. A new object opens it afresh. */
  plan: Plan | null
  onClose: () => void
  /** The categories offered when adding: those without a plan. */
  available?: readonly CategoryDto[]
  /** What else reads the plan, refetched once it is saved or ended. */
  onChanged?: () => Promise<unknown>
}

/**
 * One form for a budget, a planned income and the salary (#1265, « A · Grand
 * chiffre »): a half panel with the amount as its big figure on a white card,
 * between pale blue − and + (the category's colour stays on its badge), then the month it applies from (earlier months keep theirs), « Suivre sur
 * l'accueil » for a budget, and a note. Adding one starts on the list of
 * categories. A planned income opens it from its row, with its operations.
 */
export function PlanSheet({
  plan,
  onClose,
  available = [],
  onChanged,
}: PlanSheetProps) {
  const id = useId()
  const { shown, draft, set, page, setPage, error, setSubmitted } =
    usePlanDraft(plan)
  const [confirming, setConfirming] = useState(false)
  const kind = shown?.kind ?? 'expense'
  const words = KIND[kind]
  const adding = !shown?.category
  const { save, remove, since } = usePlanMutations(kind, draft, () => {
    setConfirming(false)
    onClose()
    return onChanged?.()
  })
  // Nothing to end, nor to look at, before a first amount.
  const existing = !adding && shown.amountCents !== undefined
  const panelPage = usePlanPage({ page, setPage, draft, set, kind, available })
  const { category } = draft

  return (
    <>
      <HalfFormSheet
        open={plan !== null}
        onClose={onClose}
        title={category && <PlanTitle category={category} />}
        description={`${words.amount}. Les mois précédents gardent le leur.`}
        onBack={adding ? () => setPage('category') : undefined}
        loading={save.isPending}
        second={
          existing
            ? {
                icon: Trash2Icon,
                label: 'Supprimer',
                name: words.stopName,
                variant: 'danger',
                solid: true,
                onClick: () => setConfirming(true),
              }
            : undefined
        }
        onSubmit={() => {
          setSubmitted(true)
          if (category && !targetError(draft.amount)) save.mutate()
        }}
        page={panelPage}
      >
        <div className="card-surface rounded-card px-3 pt-3 pb-4">
          <AmountStepper
            big
            id={`${id}-amount`}
            label={words.amount}
            color="var(--primary)"
            stepCents={words.stepCents}
            value={draft.amount}
            onChange={(amount) => set({ amount })}
            error={error}
          />
          {error ? (
            <FieldError id={`${id}-amount-error`} className="justify-center">
              {error}
            </FieldError>
          ) : (
            <p className="text-muted-foreground text-center text-sm">
              par mois
            </p>
          )}
        </div>
        <PlanRows
          kind={kind}
          draft={draft}
          set={set}
          onMonth={() => setPage('month')}
        />
        {kind === 'income' && existing && (
          <OperationsRow month={shown.month} category={shown.category!} />
        )}
      </HalfFormSheet>
      {!adding && category && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={words.ask(category.name)}
          description={`${words.gone} ${since}, ni les mois suivants. Les mois précédents gardent le leur.`}
          confirmLabel={words.confirm}
          variant="danger"
          loading={remove.isPending}
          onConfirm={() => remove.mutate()}
        />
      )}
    </>
  )
}

function PlanTitle({ category }: { category: PlanCategory }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <CategoryIcon
        icon={category.icon}
        color={category.color}
        className="size-[34px] rounded-[10px] [&_svg]:size-[18px]"
      />
      <span className="truncate">{category.name}</span>
    </span>
  )
}

/** An income's operations of the month: they leave the form, so apart. */
function OperationsRow({
  month,
  category,
}: {
  month: string
  category: PlanCategory
}) {
  const navigate = useNavigate()
  return (
    <div className={SETTING_GROUP_CLASS}>
      <SettingRow
        icon={ListIcon}
        label="Opérations"
        aria-label={`Opérations ${category.name}`}
        onClick={() =>
          void navigate({
            to: ROUTES.transactions,
            search: { month, category: category.id, kind: 'income' },
          })
        }
      />
    </div>
  )
}

interface PlanPageProps {
  page: PlanPage
  setPage: (page: PlanPage) => void
  draft: PlanDraft
  set: (change: Partial<PlanDraft>) => void
  kind: Plan['kind']
  available: readonly CategoryDto[]
}

/** The categories or the months, in the form's place in the same panel. */
function usePlanPage({
  page,
  setPage,
  draft,
  set,
  kind,
  available,
}: PlanPageProps): HalfSheetPage | undefined {
  const isMobile = useIsMobile()
  const toForm = () => setPage('form')
  if (page === 'form') return undefined
  if (page === 'month')
    return {
      title: 'À partir de',
      onBack: toForm,
      content: (
        <SheetScroll className="px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <MonthPickerPanel
            open
            large
            month={draft.from}
            max={shiftMonth(currentMonth(), MONTHS_AHEAD)}
            onSelect={(from) => {
              set({ from })
              toForm()
            }}
          />
        </SheetScroll>
      ),
    }
  return {
    title: KIND[kind].add,
    onBack: draft.category ? toForm : undefined,
    tall: true,
    content: (
      <CategoryPicker
        categories={available}
        value={draft.category?.id ?? null}
        kinds={[kind]}
        autoFocusSearch={!isMobile}
        onPick={(id) => {
          const category = available.find((one) => one.id === id)
          if (category) set({ category })
          toForm()
        }}
      />
    ),
  }
}

/** « déc. », « janv. 27 » in another year: whole at 320px. */
function startName(month: string): string {
  const [name, year] = formatShortMonth(month).split(' ')
  return month.slice(0, 4) === currentMonth().slice(0, 4)
    ? name
    : `${name} ${year.slice(2)}`
}

/** Under the amount: from when, followed or not, a note. */
function PlanRows({
  kind,
  draft,
  set,
  onMonth,
}: Pick<PlanPageProps, 'kind' | 'draft' | 'set'> & { onMonth: () => void }) {
  return (
    <div className={SETTING_GROUP_CLASS}>
      <SettingRow
        icon={CalendarIcon}
        label="À partir de"
        value={
          <span className="text-foreground font-semibold capitalize">
            {startName(draft.from)}
          </span>
        }
        onClick={onMonth}
      />
      {kind === 'expense' && (
        <SettingSwitchRow
          icon={PinIcon}
          label="Suivre sur l’accueil"
          checked={draft.tracked}
          onCheckedChange={(tracked) => set({ tracked })}
        />
      )}
      <label className="flex min-h-[56px] cursor-text items-center gap-3 px-3 py-1.5 text-[16px]">
        <SettingDisc icon={StickyNoteIcon} />
        <textarea
          aria-label="Note"
          rows={1}
          maxLength={NOTE_MAX}
          placeholder="Ajouter une note"
          value={draft.note}
          onChange={(event) => set({ note: event.target.value })}
          className="placeholder:text-muted-foreground field-sizing-content max-h-[6lh] min-w-0 flex-1 resize-none bg-transparent leading-snug outline-none"
        />
      </label>
    </div>
  )
}
