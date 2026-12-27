import { useQueries, useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { ChartPie, Plus, Sparkles, Target, Users } from 'lucide-react-native'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { sharedCategoryIds } from '@capi/shared/budget'
import { freeCategories } from '@capi/shared/budget-plan'
import { currentMonth } from '@capi/shared/calendar'
import { sharedBudgetsShown } from '@capi/shared/shared-budgets'
import type { BudgetMonthDto } from '#/api/types.gen'
import { AddPill } from '#/budget/AddPill'
import { EnvelopeLines } from '#/budget/EnvelopeLines'
import { Incomes } from '#/budget/Incomes'
import { Lines } from '#/budget/Lines'
import { setBudgetMonth, useBudgetMonth } from '#/budget/month'
import {
  openOutside,
  openPlan,
  openProposals,
  openStartShared,
} from '#/budget/open'
import { budgetMonthQuery, fixedChargesQuery } from '#/budget/queries'
import { Invitations, SharedSection } from '#/budget/Shared'
import { Summary } from '#/budget/Summary'
import { Unbudgeted } from '#/budget/Unbudgeted'
import { Loading } from '#/home/Quiet'
import { yearOf } from '#/lib/months'
import {
  categoriesQuery,
  sharedBudgetsQuery,
  sharedMonthQuery,
  useModules,
} from '#/lib/queries'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { coverageQuery } from '#/operations/queries'
import { askMonth } from '#/ui/ask-month'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { MonthBar } from '#/ui/Months'
import { SectionTitle } from '#/ui/SectionTitle'
import { Pinned } from '#/nav/head-slot'

/** An address with the web app's month (a notification, a link). */
function useAskedMonth() {
  const { month } = useLocalSearchParams<{ month?: string }>()
  useEffect(() => {
    if (month) setBudgetMonth(month)
  }, [month])
}

/** ‹ the month ›: Budget is about this month, the months before behind it. */
function BudgetMonth({ month }: { month: string }) {
  const today = currentMonth()
  const months = useQuery(coverageQuery).data?.months ?? []
  return (
    <Pinned>
      <MonthBar
        month={month}
        max={today}
        onChange={setBudgetMonth}
        onOpen={() =>
          askMonth({
            month,
            current: today,
            max: today,
            firstYear: yearOf(months.at(0) ?? today),
            withData: new Set(months),
            onPick: setBudgetMonth,
          })
        }
      />
    </Pinned>
  )
}

/**
 * Budget answers « Suis-je dans mes objectifs ? » (#434): what is left to
 * spend as its big figure, then the budgets, the fixed ones apart, the
 * budgets shared with someone, the planned incomes and what lies outside
 * any budget. It reads what the web page reads and computes nothing itself.
 */
export default function Budget() {
  useAskedMonth()
  const month = useBudgetMonth()
  const isOn = useModules()
  const budget = useQuery(budgetMonthQuery(month))
  const categories = useQuery(categoriesQuery)
  const fixed = useQuery({
    ...fixedChargesQuery(month),
    enabled: isOn('subscriptions'),
  })
  const shared = useQuery({
    ...sharedBudgetsQuery,
    enabled: isOn('shared-budget'),
  })
  const sharedOn = isOn('shared-budget') ? shared.data : undefined
  const sharedBudgets = sharedBudgetsShown(sharedOn)
  const sharedMonths = useQueries({
    queries: sharedBudgets.map((own) => sharedMonthQuery(own.id, month)),
  })
    .flatMap((read) => (read.data ? [read.data] : []))
    .filter((data) => data.lines.length > 0)
  const { data } = budget
  return (
    <Screen>
      <View style={{ gap: 14 }}>
        <PageHeader title="Budget" icon={ChartPie} />
        <BudgetMonth month={month} />
      </View>
      <Invitations
        invitations={(sharedOn?.budgets ?? []).filter(
          ({ state }) => state === 'invited',
        )}
      />
      {!data &&
        (budget.isError ? (
          <LoadError
            error={budget.error}
            busy={budget.isFetching}
            onRetry={() => void budget.refetch()}
          />
        ) : (
          <View style={{ gap: 11 }}>
            <Loading />
            <Loading />
            <Loading />
          </View>
        ))}
      {data && (
        <Filled
          data={data}
          month={month}
          free={freeCategories(categories.data ?? [], [
            ...data.items.map((item) => item.categoryId),
            ...data.income.items.map((item) => item.categoryId),
          ])}
          fixed={isOn('subscriptions') ? fixed.data : undefined}
          sharedMonths={sharedMonths}
          envelopes={isOn('envelopes')}
          canShare={(sharedOn?.candidates.length ?? 0) > 0}
        >
          {sharedBudgets.map((own) => (
            <SharedSection key={own.id} budget={own} month={month} />
          ))}
        </Filled>
      )}
    </Screen>
  )
}

function Filled({
  data,
  month,
  free,
  fixed,
  sharedMonths,
  envelopes,
  canShare,
  children,
}: {
  data: BudgetMonthDto
  month: string
  /** The categories without a plan yet. */
  free: { expense: readonly unknown[]; income: readonly unknown[] }
  fixed: Parameters<typeof Lines>[0]['fixed']
  sharedMonths: Parameters<typeof Summary>[0]['shared']
  envelopes: boolean
  /** A linked contact has no shared budget yet: one can be started. */
  canShare: boolean
  /** The budgets shared with someone, a section each. */
  children: ReactNode
}) {
  const empty = data.items.length === 0
  // A category that fills a shared line is counted there, not here (#562).
  const inShared = sharedCategoryIds(sharedMonths)
  const canAdd = free.expense.length > 0
  const addBudget = () => openPlan({ kind: 'expense', month })
  return (
    <>
      {empty ? (
        <EmptyState icon={Target} title="Pas encore de budget">
          <Button
            icon={Sparkles}
            label="Proposer mes objectifs"
            onPress={() => openProposals('expense', month)}
          />
          <Button
            kind="quiet"
            icon={Plus}
            label="À la main"
            disabled={!canAdd}
            onPress={addBudget}
          />
        </EmptyState>
      ) : (
        <>
          <Summary data={data} shared={sharedMonths} />
          <View style={{ gap: 11 }}>
            <SectionTitle
              end={
                <AddPill
                  label="Ajouter un budget"
                  disabled={!canAdd}
                  onPress={addBudget}
                />
              }
            >
              Dépenses prévues
            </SectionTitle>
            {envelopes && <EnvelopeLines month={month} />}
            <Lines
              items={data.items.filter(
                (item) => !inShared.has(item.categoryId),
              )}
              fixed={fixed}
              onOpen={(item) =>
                openPlan({ kind: 'expense', month, category: item.categoryId })
              }
            />
          </View>
        </>
      )}
      {children}
      <Incomes
        income={data.income}
        plan={data.plan}
        onEdit={(line) =>
          openPlan({ kind: 'income', month, category: line.categoryId })
        }
        onAdd={
          free.income.length > 0
            ? () => openPlan({ kind: 'income', month })
            : undefined
        }
        onPropose={() => openProposals('income', month)}
      />
      <Unbudgeted
        unbudgeted={data.unbudgeted}
        onOpen={() => openOutside(month)}
      />
      {/* The web page's « ⋮ »: quiet keys under the last block. */}
      <View style={{ gap: 8 }}>
        {!empty && (
          <Button
            kind="quiet"
            icon={Sparkles}
            label="Proposer les objectifs"
            onPress={() => openProposals('expense', month)}
          />
        )}
        {data.income.items.length > 0 && (
          <Button
            kind="quiet"
            icon={Sparkles}
            label="Proposer les revenus"
            onPress={() => openProposals('income', month)}
          />
        )}
        {canShare && (
          <Button
            kind="quiet"
            icon={Users}
            label="Budget commun"
            onPress={openStartShared}
          />
        )}
      </View>
    </>
  )
}
