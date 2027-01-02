import { holdsTitles } from '@capi/shared/accounts'
import { pricedByHand, PRICES } from '@capi/shared/title-prices'
import { useQuery } from '@tanstack/react-query'
import { Coins, LineChart, Pencil, Plus } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { openValue } from '#/accounts/open'
import { performanceQuery } from '#/accounts/queries'
import type {
  AccountDto,
  AccountPerformanceDto,
  PositionsDto,
} from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { HeadMain } from '#/nav/HeadMain'
import { PageEnd } from '#/nav/PageEnd'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { DueNote } from './DueNote'
import { History } from './History'
import { PeaFacts, DividendsFact } from './Facts'
import { Lines } from './Lines'
import { MoreInformation } from './More'
import { openDividends, openPrices } from './open'
import { positionsQuery } from './queries'
import { InvestmentResult, InvestmentValue } from './Summary'
import { radii } from '#/lib/tokens'

/** Three grey cards while the account is read. */
function Loading() {
  const theme = useTheme()
  return (
    <View accessibilityLabel="Chargement" style={{ gap: 12 }}>
      {[110, 200, 230].map((height) => (
        <View
          key={height}
          style={{
            height,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      ))}
    </View>
  )
}

/**
 * What the page's round key brings up to date, and an old value's note with
 * it: a value, or the prices typed by hand of a PEA or a compte-titres
 * (#1955: no value is typed there); none when they all come by themselves.
 */
function updateOf(
  account: AccountDto,
  positions: PositionsDto | undefined,
): { label: string; open: () => void } | null {
  if (account.archivedAt !== null) return null
  if (!holdsTitles(account.type))
    return {
      label: 'Mettre à jour la valeur',
      open: () => openValue(account.id),
    }
  return pricedByHand(positions?.lines ?? []).length > 0
    ? { label: PRICES.open, open: () => openPrices(account.id) }
    : null
}

/** The value and the result, or the first value to add. */
function Summary({
  account,
  figures,
  positions,
  today,
}: {
  account: AccountDto
  figures: AccountPerformanceDto
  positions: PositionsDto | undefined
  today: string
}) {
  const update = updateOf(account, positions)
  if (figures.valueCents === null)
    return (
      <EmptyState icon={LineChart} title="Pas encore de valeur">
        {account.archivedAt === null && (
          <Button
            icon={Plus}
            label="Ajouter une valeur"
            onPress={() => openValue(account.id)}
          />
        )}
      </EmptyState>
    )
  return (
    <View style={{ gap: 14 }}>
      {update && (
        <HeadMain icon={Pencil} label={update.label} onPress={update.open} />
      )}
      <InvestmentValue performance={figures} today={today} />
      {figures.stale && <DueNote type={account.type} onUpdate={update?.open} />}
      <InvestmentResult account={account} performance={figures}>
        {account.type === 'brokerage' && (
          <PeaFacts
            account={account}
            investedCents={figures.contributionsCents}
            today={today}
          />
        )}
        {holdsTitles(account.type) && (
          <DividendsFact
            accountId={account.id}
            quiet={account.type === 'brokerage'}
          />
        )}
      </InvestmentResult>
    </View>
  )
}

/**
 * A PEA, a compte-titres, a life insurance or employee savings (#1340), in
 * the web page's order: the value and its change, what was invested and
 * the result with the account's own facts, the lines of a PEA or a
 * compte-titres, its « Historique », « Plus d’informations », then its rare
 * actions. An archived account only shows.
 */
export function InvestmentPage({
  account,
  today,
  edit,
}: {
  account: AccountDto
  today: string
  /** « Modifier le compte », the page's last key. */
  edit: ReactNode
}) {
  const withPositions = holdsTitles(account.type)
  const performance = useQuery(performanceQuery(account.id))
  const positions = useQuery({
    ...positionsQuery(account.id),
    enabled: withPositions,
  })
  const writable = account.archivedAt === null

  if (performance.isError && !performance.data)
    return (
      <LoadError
        error={performance.error}
        busy={performance.isFetching}
        onRetry={() => void performance.refetch()}
      />
    )
  const figures = performance.data
  if (!figures || (withPositions && !positions.data && !positions.isError))
    return <Loading />
  const lines = positions.data
  const valued = figures.valueCents !== null
  return (
    <>
      {/* Without a title yet, its own card asks for the first one. */}
      {(valued || !withPositions) && (
        <Summary
          account={account}
          figures={figures}
          positions={lines}
          today={today}
        />
      )}
      {lines && (
        <Lines accountId={account.id} data={lines} writable={writable} />
      )}
      <History performance={figures} />
      <MoreInformation
        account={account}
        valueCount={figures.snapshots.length}
      />
      <PageEnd>
        {writable && valued && withPositions && (
          <Button
            kind="card"
            icon={Coins}
            label="Ajouter un dividende"
            onPress={() => openDividends(account.id, true)}
          />
        )}
        {edit}
      </PageEnd>
    </>
  )
}
