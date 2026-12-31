import { MONTHS_AHEAD, PLAN_WORDS } from '@capi/shared/budget-plan'
import type { PlanKind } from '@capi/shared/budget-plan'
import { currentMonth, shiftMonth } from '@capi/shared/calendar'
import type { CategoryDto } from '#/api/types.gen'
import { yearOf } from '#/lib/months'
import { CategoryPicker } from '#/ui/CategoryPicker'
import { EmptyState } from '#/ui/EmptyState'
import { MonthPicker } from '#/ui/Months'
import { Tags } from 'lucide-react-native'
import { PanelPage } from '#/ui/PanelPage'

/** A new plan's category: those without one yet. */
export function CategoryPage({
  kind,
  categories,
  value,
  back,
  onPick,
}: {
  kind: PlanKind
  categories: readonly CategoryDto[]
  value: string | null
  /** Back to the form, once a category was chosen. */
  back?: { label: string; onPress: () => void }
  onPick: (category: CategoryDto) => void
}) {
  return (
    <PanelPage title={PLAN_WORDS[kind].add} back={back}>
      {categories.length === 0 ? (
        <EmptyState icon={Tags} title="Chaque catégorie a déjà le sien" />
      ) : (
        <CategoryPicker
          categories={categories}
          kinds={[kind]}
          value={value}
          onPick={onPick}
        />
      )}
    </PanelPage>
  )
}

/** « À partir de »: this month, or up to a year ahead. */
export function MonthPage({
  month,
  onBack,
  onPick,
}: {
  month: string
  onBack: () => void
  onPick: (month: string) => void
}) {
  const today = currentMonth()
  return (
    <PanelPage
      title="À partir de"
      back={{ label: 'Retour au formulaire', onPress: onBack }}
    >
      <MonthPicker
        month={month}
        current={today}
        max={shiftMonth(today, MONTHS_AHEAD)}
        firstYear={Math.min(yearOf(month), yearOf(today) - 1)}
        // Every month can take a plan: none is faint.
        withData={
          new Set(
            Array.from({ length: 36 + MONTHS_AHEAD }, (_, i) =>
              shiftMonth(today, MONTHS_AHEAD - i),
            ),
          )
        }
        onPick={onPick}
      />
    </PanelPage>
  )
}
