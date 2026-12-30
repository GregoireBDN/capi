import {
  Check,
  Clock,
  HandCoins,
  PiggyBank,
  Plus,
  Sparkles,
  TriangleAlert,
} from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { incomeDay, incomeLineState } from '@capi/shared/budget'
import { rowBar } from '@capi/shared/figure-bar'
import type { IncomeTone } from '@capi/shared/budget'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import type {
  BudgetIncomeDto,
  BudgetIncomeLineDto,
  BudgetPlanDto,
} from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { AddPill } from '#/ui/AddPill'
import { Block } from './Block'
import { NARROW } from './Lines'

const STATE_ICONS = { good: Check, warning: TriangleAlert, muted: Clock }

/**
 * « Revenus prévus » (#315, the owner's « C · Rangées + ligne À épargner »):
 * each planned income a row like the budgets, its bar what came in, its
 * state an icon at the end; then « À épargner ». A row opens its form.
 */
export function Incomes({
  income,
  plan,
  onEdit,
  onAdd,
  onPropose,
}: {
  income: BudgetIncomeDto
  plan: BudgetPlanDto
  onEdit: (line: BudgetIncomeLineDto) => void
  /** Absent once every income category has its plan. */
  onAdd?: () => void
  onPropose: () => void
}) {
  const theme = useTheme()
  const { items } = income
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={
          items.length > 0 &&
          onAdd && <AddPill label="Ajouter un revenu" onPress={onAdd} />
        }
      >
        Revenus prévus
      </SectionTitle>
      {items.length === 0 ? (
        <Card>
          <EmptyState
            inline
            icon={HandCoins}
            color={theme.chart6}
            title="Pas encore de revenu"
          >
            <Button
              icon={Sparkles}
              label="Proposer mes revenus"
              onPress={onPropose}
            />
            {onAdd && (
              <Button
                kind="quiet"
                icon={Plus}
                label="À la main"
                onPress={onAdd}
              />
            )}
          </EmptyState>
        </Card>
      ) : (
        <>
          {items.map((line) => (
            <IncomeRow
              key={line.categoryId}
              line={line}
              onPress={() => onEdit(line)}
            />
          ))}
          <ToSave plan={plan} />
        </>
      )}
    </View>
  )
}

function IncomeRow({
  line,
  onPress,
}: {
  line: BudgetIncomeLineDto
  onPress: () => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const state = incomeLineState(line)
  const tones: Record<IncomeTone, string> = {
    good: theme.good,
    warning: theme.amber,
    muted: theme.muted,
  }
  const StateIcon = STATE_ICONS[state.tone]
  const day = incomeDay(line)
  return (
    <Block
      icon={categoryIcon(line.icon)}
      color={line.color}
      name={line.name}
      label={`${line.name}, ${state.text}, ${formatCents(line.receivedCents ?? 0)} reçus sur ${formatCents(line.plannedCents)}, modifier`}
      end={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <StateIcon size={16} strokeWidth={2.4} color={tones[state.tone]} />
          {day && width > NARROW && (
            <T size={15.5} color={tones[state.tone]} tabular>
              {day}
            </T>
          )}
          <T weight={700} tabular>
            {formatWholeEuros(line.plannedCents)}
          </T>
        </View>
      }
      bar={{
        bar: rowBar({
          doneCents: line.receivedCents ?? 0,
          targetCents: line.plannedCents,
        }),
        color: line.color ?? theme.primary,
      }}
      onPress={onPress}
    />
  )
}

/**
 * « À épargner »: planned income − budgeted expenses, one white row under
 * the incomes; « Le plan dépense plus » when it is negative (amber, #959).
 */
function ToSave({ plan }: { plan: BudgetPlanDto }) {
  const theme = useTheme()
  if (plan.toSaveCents === null) return null
  const short = plan.toSaveCents < 0
  return (
    <Card
      accessible
      style={{
        minHeight: 60,
        borderRadius: 30,
        gap: 12,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={PiggyBank} color={short ? theme.over : theme.chart6} />
      <T weight={600} numberOfLines={1} style={{ flex: 1 }}>
        {short ? 'Le plan dépense plus' : 'À épargner'}
      </T>
      <T weight={700} tabular color={short ? theme.amber : undefined}>
        {formatWholeEuros(Math.abs(plan.toSaveCents))}
      </T>
    </Card>
  )
}
