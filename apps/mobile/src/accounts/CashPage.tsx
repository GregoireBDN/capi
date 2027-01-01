import {
  balancePoints,
  importsNeedCare,
  importsSummary,
  missingStatement,
  recurringDebitsSummary,
  upToLabel,
} from '@capi/shared/account-page'
import type { BalanceHistory, CurvePoint } from '@capi/shared/account-page'
import { formatMonth } from '@capi/shared/calendar'
import { maskAmount } from '@capi/shared/discreet'
import {
  formatCents,
  formatSignedWholeEuros,
  formatWholeEuros,
} from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import type { UseQueryResult } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ArrowRightLeft, FileUp, Plus, Repeat } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { AccountDto, AccountMonthFlowsDto } from '#/api/types.gen'
import { AccountEnvelopes } from '#/envelopes/AccountEnvelopes'
import { FlowBar } from '#/home/FlowBar'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { itemsQuery } from '#/subscriptions/queries'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { BalanceCurve } from './BalanceCurve'
import { Latest } from './Latest'
import { addOn, openImports } from './open'
import {
  balanceHistoryQuery,
  importsQuery,
  monthFlowsQuery,
  performanceQuery,
} from './queries'
import { QuietMonth } from './QuietMonth'
import { ValuesRow } from './ValuesRow'

/**
 * Beside the figure, as on the dashboard's « Patrimoine »: what the balance
 * gained since the curve's first month end, and the day shown under it,
 * « Au 8 déc. » or the touched month end.
 */
function BalanceAside({
  points,
  shown,
  fallback,
}: {
  points: CurvePoint[]
  shown: number
  fallback: string | null
}) {
  const theme = useTheme()
  const point = points.at(shown)
  const gain = point && points.length > 1 ? point.cents - points[0].cents : null
  const label = point?.label ?? fallback
  if (label === null) return null
  return (
    <View accessible style={{ alignItems: 'flex-end' }}>
      {gain !== null && (
        <T
          size={16.5}
          weight={600}
          tabular
          color={gain >= 0 ? theme.good : theme.bad}
        >
          {formatSignedWholeEuros(gain)}
        </T>
      )}
      <T size={15} weight={500} color={theme.muted}>
        {label}
      </T>
    </View>
  )
}

const shownBalance = (cents: number | null) =>
  cents === null ? '—' : formatWholeEuros(cents)

const signed = (cents: number) =>
  maskAmount(cents > 0 ? `+${formatCents(cents)}` : formatCents(cents))

/**
 * Money in and out of the month, transfers included, as the dashboard's
 * talking bar: the month and its change above it. Without any operation,
 * the sleeping pig (#1903).
 */
function MonthFlows({ flows }: { flows: AccountMonthFlowsDto }) {
  const theme = useTheme()
  const month = formatMonth(flows.period.month)
  if (flows.count === 0) return <QuietMonth month={flows.period.month} />
  const tone =
    flows.netCents > 0
      ? theme.good
      : flows.netCents < 0
        ? theme.bad
        : theme.foreground
  return (
    <View style={{ gap: 8 }}>
      <View
        accessible
        accessibilityLabel={`${month}, variation ${signed(flows.netCents)}`}
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 12,
          paddingHorizontal: 5,
        }}
      >
        <T size={16.5} weight={500} color={theme.muted}>
          {month}
        </T>
        <T size={16.5} weight={600} tabular color={tone}>
          {signed(flows.netCents)}
        </T>
      </View>
      <FlowBar
        inCents={flows.inCents}
        outCents={Math.abs(flows.outCents)}
        inLabel="Entrées"
        outLabel="Sorties"
      />
    </View>
  )
}

/**
 * Where the account stands: its balance, its month ends as a curve (cut
 * short while a statement is missing), the month's money in and out.
 */
function Standing({
  account,
  history,
  today,
  onImport,
}: {
  account: AccountDto
  history: UseQueryResult<BalanceHistory>
  today: string
  /** Without it the account is archived. */
  onImport?: () => void
}) {
  const flows = useQuery(monthFlowsQuery(account.id))
  const [active, setActive] = useState<number | null>(null)
  const year = today.slice(0, 4)
  const points = balancePoints(account, history.data, year)
  const touched = active === null ? undefined : points.at(active)
  const why = missingStatement(history.data, today)
  return (
    <View style={{ gap: 14 }}>
      <BigFigure
        label="Solde"
        value={shownBalance(touched?.cents ?? account.balanceCents)}
        aside={
          !history.isPending && (
            <BalanceAside
              points={points}
              shown={active ?? points.length - 1}
              fallback={upToLabel(account, history.data, year)}
            />
          )
        }
      />
      <BalanceCurve
        points={points}
        active={active}
        onActive={setActive}
        gap={why === null || history.isPending ? null : { why, onImport }}
      />
      {flows.data && flows.data.period.status !== 'empty' && (
        <MonthFlows flows={flows.data} />
      )}
    </View>
  )
}

/**
 * « Plus d’informations » (#447): the account's statements and the
 * recurring debits paid from it, each a way to its page (#1277).
 */
function MoreInformation({
  account,
  history,
  today,
  source,
}: {
  account: AccountDto
  history: BalanceHistory | undefined
  today: string
  source?: ReactNode
}) {
  const theme = useTheme()
  const imports = useQuery(importsQuery)
  const recurring = useQuery(itemsQuery)
  const performance = useQuery(performanceQuery(account.id))
  const mine = (imports.data ?? []).filter(
    (item) => item.accountId === account.id,
  )
  const debits = recurringDebitsSummary(recurring.data ?? [], account.id)
  // An archived account without any import has nothing to show there.
  const statements =
    account.archivedAt === null || imports.isPending || mine.length > 0
  const careful = importsNeedCare(history, mine)
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>Plus d’informations</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {source}
        {statements && (
          <Row
            leading={
              <Disc
                icon={FileUp}
                color={careful ? theme.amber : theme.primary}
              />
            }
            title="Relevés"
            subtitle={
              imports.data ? importsSummary(history, today, mine) : undefined
            }
            onPress={() => openImports(account.id)}
          />
        )}
        {debits !== null && (
          <Row
            leading={<Disc icon={Repeat} color={theme.primary} />}
            title="Abonnements"
            subtitle={debits}
            onPress={() => {
              haptic.open()
              router.push({
                pathname: '/subscriptions',
                params: { account: account.id },
              })
            }}
          />
        )}
        <ValuesRow
          bare
          account={account}
          count={performance.data?.snapshots.length}
        />
      </Card>
    </View>
  )
}

/**
 * A checking or savings account (#293): its balance and the day it is up
 * to, its month ends as a curve a finger reads, the month's money in and
 * out, its latest operations, then its statements and recurring debits.
 * An archived account only shows: nothing is added to it.
 */
export function CashPage({
  account,
  today,
  source,
}: {
  account: AccountDto
  today: string
  /** Its row « Source » (#1524), the first of « Plus d’informations ». */
  source?: ReactNode
}) {
  const history = useQuery(balanceHistoryQuery(account.id))
  const writable = account.archivedAt === null
  const onImport = writable ? () => openImports(account.id) : undefined
  const add = writable && (
    <Button
      kind="quiet"
      icon={Plus}
      label="Ajouter une opération"
      onPress={() => addOn(account.id)}
    />
  )

  if (account.balanceCents === null && !history.isPending)
    return (
      <EmptyState icon={ArrowRightLeft} title="Pas encore d’opération">
        {onImport && (
          <Button icon={FileUp} label="Importer un relevé" onPress={onImport} />
        )}
        {add}
      </EmptyState>
    )
  return (
    <>
      <Standing
        account={account}
        history={history}
        today={today}
        onImport={onImport}
      />
      <Latest account={account} count={8} empty="Pas encore d’opération">
        {onImport && (
          <Button icon={FileUp} label="Importer un relevé" onPress={onImport} />
        )}
      </Latest>
      <AccountEnvelopes accountId={account.id} writable={writable} />
      <MoreInformation
        account={account}
        history={history.data}
        today={today}
        source={source}
      />
      {onImport && (
        <View style={{ gap: 10 }}>
          <Button
            kind="quiet"
            icon={FileUp}
            label="Importer un relevé"
            onPress={onImport}
          />
          {add}
        </View>
      )}
    </>
  )
}
