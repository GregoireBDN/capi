import {
  categoryIconComponent,
  ConfirmDialog,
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
import { asUsual } from '@capi/shared/amount-shortcut'
import { parseEurosToCents, targetError } from '@capi/shared/amounts'
import { CategoryPicker } from '#/components/categories'
import { MonthPickerPanel } from '#/components/month'
import {
  HalfFormSheet,
  MoneyCard,
  PlannedAmount,
  SheetScroll,
} from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { currentMonth, shiftMonth } from '@capi/shared/calendar'
import { ROUTES } from '#/lib/routes'
import {
  MONTHS_AHEAD,
  NOTE_MAX,
  PLAN_WORDS,
  planStartName,
} from '@capi/shared/budget-plan'
import type { Plan, PlanCategory, PlanDraft } from '@capi/shared/budget-plan'
import { usePlanDraft, usePlanMutations } from './plan-form'
import type { PlanPage } from './plan-form'
import { usePlanFacts } from './queries'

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
 * One form for a budget, a planned income and the salary (#1265, #1691): a
 * money card with the category's badge, the amount between − and +, its usual
 * amount as one key and what the month already holds of it, then the month it applies from (earlier months keep theirs), « Suivre sur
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
  const words = PLAN_WORDS[kind]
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
        title={category?.name}
        card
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
        {category && (
          <PlanCard
            id={`${id}-amount`}
            kind={kind}
            month={shown?.month}
            category={category}
            draft={draft}
            set={set}
            error={error}
          />
        )}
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

/** What the plan is about, its amount and what the month says of it. */
function PlanCard({
  id,
  kind,
  month,
  category,
  draft,
  set,
  error,
}: Pick<PlanPageProps, 'kind' | 'draft' | 'set'> & {
  id: string
  month: string | undefined
  category: PlanCategory
  error: string | null
}) {
  const words = PLAN_WORDS[kind]
  const color = category.color ?? 'var(--primary)'
  const Icon = categoryIconComponent(category.icon)
  const { doneCents, usualCents } = usePlanFacts(month, {
    kind,
    categoryId: category.id,
    from: draft.from,
  })
  return (
    <MoneyCard
      id={id}
      badge={{ color, children: <Icon aria-hidden strokeWidth={1.9} /> }}
      name={category.name}
    >
      <PlannedAmount
        id={id}
        label={words.amount}
        kind={kind}
        doneCents={doneCents}
        color={color}
        shortcut={asUsual(usualCents, parseEurosToCents(draft.amount))}
        stepCents={words.stepCents}
        value={draft.amount}
        onChange={(amount) => set({ amount })}
        error={error}
      />
    </MoneyCard>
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
    title: PLAN_WORDS[kind].add,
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
            {planStartName(draft.from)}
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
