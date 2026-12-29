import { CalendarDays, List, Pin, StickyNote } from 'lucide-react-native'
import { parseEurosToCents } from '@capi/shared/amounts'
import { asUsual } from '@capi/shared/amount-shortcut'
import { NOTE_MAX, PLAN_WORDS, planStartName } from '@capi/shared/budget-plan'
import type { PlanDraft, PlanKind } from '@capi/shared/budget-plan'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyPage } from '#/amount/MoneyPage'
import { PlannedAmount } from '#/amount/PlannedAmount'
import type { CategoryDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SwitchRow, TextRow, ValueRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'

export type Draft = PlanDraft<CategoryDto>

const CARD = { paddingVertical: 6, paddingHorizontal: 14 }
/** « Enregistrer », and « Supprimer » under it. */
const FOOT = { save: 150, both: 250 }

/**
 * One form for a budget and a planned income (#1265, #1691): a money card
 * with the amount between − and + and what the month already holds of it,
 * then the month it applies from (earlier months keep theirs), « Suivre sur l’accueil » for a budget, a note. An income
 * already planned has its operations in a row of its own.
 */
export function PlanForm({
  kind,
  draft,
  doneCents,
  usualCents,
  existing,
  error,
  failure,
  back,
  onChange,
  onMonth,
  onOperations,
}: {
  kind: PlanKind
  draft: Draft
  /** Spent or received in the month; null when it says nothing. */
  doneCents: number | null
  /** « Comme d’habitude »: undefined until it is known, null without one. */
  usualCents: number | null | undefined
  /** It has an amount in effect: it can be ended. */
  existing: boolean
  /** What is wrong with the amount, once « Enregistrer » was pressed. */
  error: string | null
  /** Why the save was refused. */
  failure: string | null
  back?: () => void
  onChange: (change: Partial<Draft>) => void
  onMonth: () => void
  /** An income's operations of the month. */
  onOperations?: () => void
}) {
  const theme = useTheme()
  const words = PLAN_WORDS[kind]
  const { category } = draft
  const color = category?.color ?? theme.primary
  return (
    <MoneyPage foot={existing ? FOOT.both : FOOT.save}>
      <MoneyCard
        badge={{ icon: categoryIcon(category?.icon ?? null), color }}
        name={category?.name ?? words.add}
        onBack={back}
      >
        <PlannedAmount
          kind={kind}
          label={words.amount}
          value={draft.amount}
          stepCents={words.stepCents}
          doneCents={doneCents}
          color={color}
          shortcut={asUsual(usualCents, parseEurosToCents(draft.amount))}
          error={error}
          // A new plan starts on its amount; one in effect is read first.
          autoFocus={!existing && category !== null}
          onChange={(amount) => onChange({ amount })}
        />
      </MoneyCard>
      <Card style={CARD}>
        <ValueRow
          icon={CalendarDays}
          color={theme.chart4}
          label="À partir de"
          value={planStartName(draft.from)}
          onPress={onMonth}
        />
        {kind === 'expense' && (
          <SwitchRow
            icon={Pin}
            color={theme.chart1}
            label="Suivre sur l’accueil"
            value={draft.tracked}
            onChange={(tracked) => onChange({ tracked })}
          />
        )}
        <TextRow
          icon={StickyNote}
          color={theme.chart3}
          label="Ajouter une note"
          value={draft.note}
          maxLength={NOTE_MAX}
          onChange={(note) => onChange({ note })}
        />
      </Card>
      {onOperations && (
        <Card style={CARD}>
          <ValueRow
            icon={List}
            color={theme.chart7}
            label="Opérations"
            onPress={onOperations}
          />
        </Card>
      )}
      {failure && (
        <T
          size={16.5}
          color={theme.destructive}
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center' }}
        >
          {failure}
        </T>
      )}
    </MoneyPage>
  )
}
