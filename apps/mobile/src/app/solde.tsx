import { valueHistoryKind } from '@capi/shared/account-values'
import { holdsTitles, isInvestmentType } from '@capi/shared/accounts'
import { currentDay } from '@capi/shared/calendar'
import { statementWords } from '@capi/shared/positions'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Keyboard, View } from 'react-native'
import { accountQuery, performanceQuery } from '#/accounts/queries'
import { PastValue } from '#/accounts/PastValue'
import { ValueForm } from '#/accounts/ValueForm'
import { ValueList } from '#/accounts/ValueList'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import {
  afterInvestmentChanged,
  positionsQuery,
  removeStatement,
} from '#/investments/queries'
import { useModules } from '#/lib/queries'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

/**
 * An account's typed values, one half panel: `?account=` opens a new value
 * or balance, `&date=` the one of that day to correct, `&liste=1` their
 * history first, whose rows and « Ajouter » turn to the form, a page of
 * the same panel.
 */
export default function ValuePanel() {
  const params = useLocalSearchParams<{
    account: string
    date?: string
    liste?: string
  }>()
  const account = useQuery(accountQuery(params.account))
  const performance = useQuery(performanceQuery(params.account))
  const failed = account.isError
    ? account
    : performance.isError
      ? performance
      : null
  return (
    <Sheet>
      {account.data && performance.data ? (
        <Pages
          account={account.data}
          performance={performance.data}
          date={params.date}
          list={params.liste === '1'}
        />
      ) : (
        failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

/**
 * What an investment's values carry (#360, #1281): the invested amount that
 * counts at each date, the one a new value starts on (only while it is
 * typed on the values: a base counts from its own day), and the statements
 * of a PEA's or a compte-titres' lines by their day.
 */
function useInvestment(
  account: AccountDto,
  performance: AccountPerformanceDto,
) {
  const investment = isInvestmentType(account.type)
  const positions = useQuery({
    ...positionsQuery(account.id),
    enabled: holdsTitles(account.type),
  })
  const assistant = useModules()('assistant')
  if (!investment) return null
  return {
    invested: new Map(
      performance.contributionsHistory.map((point) => [
        point.date,
        point.contributionsCents,
      ]),
    ),
    startCents:
      performance.investedBase || performance.contributionsSource === 'links'
        ? null
        : performance.contributionsCents,
    statements: new Map(
      (positions.data?.statements ?? []).map((statement) => [
        statement.asOf,
        statementWords(statement, assistant),
      ]),
    ),
  }
}

function Pages({
  account,
  performance,
  date,
  list,
}: {
  account: AccountDto
  performance: AccountPerformanceDto
  date?: string
  list: boolean
}) {
  const { snapshots } = performance
  const investment = useInvestment(account, performance)
  const today = currentDay()
  const kind = valueHistoryKind(account)
  const writable = account.archivedAt === null
  // Made of its titles (#1955): its past values are read, none is typed.
  const titles = holdsTitles(account.type)
  const [editing, setEditing] = useState(() =>
    snapshots.find((snapshot) => snapshot.date === date),
  )
  const [step, setStep] = useState(list ? 0 : 1)
  // Each value opened from the list starts the form again.
  const [opened, setOpened] = useState(0)
  if (kind === null || ((!writable || titles) && !list))
    return (
      <View style={{ padding: 18, paddingTop: 40 }}>
        <EmptyState icon={SearchX} title="Rien à saisir sur ce compte" />
      </View>
    )
  const done = () => {
    Keyboard.dismiss()
    if (list) setStep(0)
    else router.back()
  }
  const statement =
    editing && investment?.statements.has(editing.date)
      ? {
          remove: () =>
            removeStatement(account.id, editing.date).then(
              afterInvestmentChanged,
            ),
        }
      : undefined
  const pages = (page: ReactNode, dock: ReactNode) =>
    list ? (
      <>
        {/* The list turns to the form by a row or « Ajouter », the form
            back by its ‹: no finger slides between them. */}
        <PanelPages step={step} onStep={setStep} locked>
          {[
            <ValueList
              key="list"
              kind={kind}
              snapshots={snapshots}
              statements={investment?.statements}
              titles={titles}
              onEdit={
                writable
                  ? (snapshot) => {
                      setEditing(snapshot)
                      setOpened((count) => count + 1)
                      setStep(1)
                    }
                  : undefined
              }
            />,
            // Only while it shows: its field takes the keyboard.
            step === 1 ? page : <View key="none" />,
          ]}
        </PanelPages>
        {step === 1 && dock}
      </>
    ) : (
      <>
        {page}
        {dock}
      </>
    )
  if (titles)
    return (
      <PastValue
        account={account}
        snapshot={editing}
        statement={statement}
        onBack={done}
      >
        {pages}
      </PastValue>
    )
  return (
    <ValueForm
      opening={opened}
      account={account}
      last={performance}
      today={today}
      snapshot={editing}
      invested={investment ?? undefined}
      onDone={done}
      onBack={list ? done : undefined}
    >
      {pages}
    </ValueForm>
  )
}
