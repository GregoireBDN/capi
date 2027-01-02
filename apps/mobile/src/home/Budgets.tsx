import { pickLines } from '@capi/shared/dashboard'
import { useQuery } from '@tanstack/react-query'
import { Plus, RotateCw, WalletCards } from 'lucide-react-native'
import { View } from 'react-native'
import { categoryIcon } from '#/lib/icons'
import { budgetsQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardWidgetDto, EnvelopeDto } from '#/api/types.gen'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { SectionTitle } from '#/ui/SectionTitle'
import { FilledRow } from './FilledRow'
import { LeftFigure, leftWords } from './LeftFigure'
import { openEditor, openPage, openTrackedBudget } from './open'
import { Loading, Quiet } from './Quiet'

/**
 * « Budgets suivis »: the month's budgets chosen in its settings, else those
 * flagged « suivre pendant le mois »; a tap on one notes an expense in it.
 */
export function BudgetsSection({
  widget,
  onAdd,
}: {
  widget: DashboardWidgetDto
  onAdd: (categoryId: string) => void
}) {
  const chosen = widget.categoryIds ?? null
  const budgets = useQuery(budgetsQuery(chosen !== null))
  const { data } = budgets
  const lines = !data
    ? []
    : chosen === null
      ? data.items
      : pickLines(data.items, chosen)
  const empty = data !== undefined && lines.length === 0
  // None shown: is there one to choose, or is the first still to add?
  const every = useQuery({ ...budgetsQuery(true), enabled: empty })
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
      {empty && every.isLoading && <Loading />}
      {empty && !every.isLoading && (
        <NoneShown
          noBudget={every.data?.items.length === 0}
          onChoose={() => openEditor(widget.type)}
        />
      )}
      {lines.map((line) => (
        <BudgetRow
          key={line.categoryId}
          line={line}
          onPress={() => onAdd(line.categoryId)}
        />
      ))}
    </View>
  )
}

/**
 * No budget on the dashboard: « Choisir » among those there are, or, with
 * none at all, « Ajouter un budget » (the owner, 2027-01-02: « Choisir »
 * opened a panel with nothing in it).
 */
function NoneShown({
  noBudget,
  onChoose,
}: {
  noBudget: boolean
  onChoose: () => void
}) {
  return (
    <Card>
      <EmptyState
        inline
        icon={WalletCards}
        title={noBudget ? 'Aucun budget' : 'Aucun budget suivi'}
      >
        {noBudget ? (
          <Button
            icon={Plus}
            label="Ajouter un budget"
            onPress={() => openTrackedBudget()}
          />
        ) : (
          <Button icon={Plus} label="Choisir" onPress={onChoose} />
        )}
      </EmptyState>
    </Card>
  )
}

function BudgetRow({
  line,
  onPress,
}: {
  line: EnvelopeDto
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
      onPress={onPress}
    >
      <LeftFigure
        remainingCents={line.remainingCents}
        ahead={line.aheadOfPace}
      />
    </FilledRow>
  )
}
