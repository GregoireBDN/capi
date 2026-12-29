import { planSince } from '@capi/shared/budget-plan'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyPage } from '#/amount/MoneyPage'
import { PlannedAmount } from '#/amount/PlannedAmount'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { NameRow } from '#/ui/SettingRow'

export const LINE_NAME_MAX = 40
const STEP_CENTS = 5000

export interface LineDraft {
  name: string
  icon: string
  /** As typed. */
  amount: string
}

/**
 * A shared line's name, icon and target, adding one or changing it, on the
 * money panels' card (#1707): its badge opens the icons, the target is the
 * big figure (#1265), the name is typed under the card.
 */
export function SharedLineForm({
  draft,
  month,
  color,
  spentCents,
  existing,
  errors,
  failure,
  onBack,
  onChange,
  onIcon,
}: {
  draft: LineDraft
  /** The month the line, or its new target, starts. */
  month: string
  color: string | null
  /** Spent by both in the month; null for a new line. */
  spentCents: number | null
  existing: boolean
  /** What is wrong, once « Enregistrer » was pressed. */
  errors: { name: string | null; amount: string | null }
  failure: string | null
  onBack?: () => void
  onChange: (change: Partial<LineDraft>) => void
  onIcon: () => void
}) {
  const theme = useTheme()
  const tone = color ?? theme.primary
  return (
    <MoneyPage foot={existing ? 250 : 150}>
      <MoneyCard
        badge={{ icon: categoryIcon(draft.icon), color: tone }}
        name={draft.name.trim() || 'Nouvelle ligne'}
        onIcon={onIcon}
        onBack={onBack}
      >
        <PlannedAmount
          label="Objectif par mois"
          value={draft.amount}
          stepCents={STEP_CENTS}
          doneCents={spentCents}
          color={tone}
          error={errors.amount}
          autoFocus={false}
          onChange={(amount) => onChange({ amount })}
        />
      </MoneyCard>
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <NameRow
          color={theme.primary}
          value={draft.name}
          placeholder="Courses"
          maxLength={LINE_NAME_MAX}
          autoFocus={!existing}
          onChange={(name) => onChange({ name })}
        />
        {errors.name && (
          <T
            size={15.5}
            color={theme.destructive}
            accessibilityLiveRegion="polite"
            style={{ textAlign: 'right', paddingBottom: 8 }}
          >
            {errors.name}
          </T>
        )}
      </Card>
      <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
        {`Pour vous deux, ${planSince(month)}`}
      </T>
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
