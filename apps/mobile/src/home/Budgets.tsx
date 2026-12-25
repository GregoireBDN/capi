import { pickLines } from '@capi/shared/dashboard'
import { useQuery } from '@tanstack/react-query'
import { Plus, RotateCw, WalletCards } from 'lucide-react-native'
import { View } from 'react-native'
import { categoryIcon } from '#/lib/icons'
import { budgetsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardWidgetDto, EnvelopeDto } from '#/api/types.gen'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { SectionTitle } from '#/ui/SectionTitle'
import { FilledRow } from './FilledRow'
import { LeftFigure, leftWords } from './LeftFigure'
import { openEditor, openPage } from './open'
import { Loading, Quiet } from './Quiet'
import { SharedBudgets } from './SharedBudgets'

/** Where a budget's landmark stands: 80 % spent (#1090). */
const SPENT_MARK = 0.8

/**
 * « Budgets suivis »: the month's budgets chosen in its settings, else those
 * flagged « suivre pendant le mois »; a tap on one notes an expense in it.
 * The budgets shared with someone come after them.
 */
export function BudgetsSection({
  widget,
  onAdd,
}: {
  widget: DashboardWidgetDto
  onAdd: (categoryId: string) => void
}) {
  const isOn = useModules()
  const chosen = widget.categoryIds ?? null
  const budgets = useQuery(budgetsQuery(chosen !== null))
  const { data } = budgets
  const lines = !data
    ? []
    : chosen === null
      ? data.items
      : pickLines(data.items, chosen)
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle onOpen={() => openPage('/budget')}>
        Budgets suivis
      </SectionTitle>
      {!data &&
        (budgets.isError ? (
          <View style={{ gap: 8 }}>
            <Quiet>Budgets suivis indisponibles</Quiet>
            <Button
              kind="quiet"
              icon={RotateCw}
              label="Réessayer"
              busy={budgets.isFetching}
              onPress={() => void budgets.refetch()}
            />
          </View>
        ) : (
          <Loading />
        ))}
      {data && lines.length === 0 && (
        <Card>
          <EmptyState inline icon={WalletCards} title="Aucun budget suivi">
            <Button
              icon={Plus}
              label="Choisir"
              onPress={() => openEditor(widget.type)}
            />
          </EmptyState>
        </Card>
      )}
      {lines.map((line) => (
        <BudgetRow
          key={line.categoryId}
          line={line}
          onPress={() => onAdd(line.categoryId)}
        />
      ))}
      {isOn('shared-budget') && <SharedBudgets />}
    </View>
  )
}

/** One budget by what is left of it; a tap notes an expense in it. */
export function BudgetRow({
  line,
  onPress,
}: {
  line: Pick<
    EnvelopeDto,
    'name' | 'icon' | 'color' | 'remainingCents' | 'targetCents' | 'aheadOfPace'
  >
  onPress: () => void
}) {
  const theme = useTheme()
  const over = line.remainingCents < 0
  return (
    <FilledRow
      icon={categoryIcon(line.icon)}
      color={line.color ?? theme.primary}
      name={line.name}
      label={`${line.name}, ${leftWords(line.remainingCents)}, ajouter une dépense`}
      fill={{
        value: over ? 1 : line.remainingCents,
        max: over ? 1 : line.targetCents,
        // Amber only once over, never before.
        color: over ? theme.over : undefined,
      }}
      // A tick where 80 % is spent: the fill is what is left.
      mark={over ? undefined : 1 - SPENT_MARK}
      onPress={onPress}
    >
      <LeftFigure
        remainingCents={line.remainingCents}
        ahead={line.aheadOfPace}
      />
    </FilledRow>
  )
}
