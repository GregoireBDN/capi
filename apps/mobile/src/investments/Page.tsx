import { useQuery } from '@tanstack/react-query'
import { Coins, LineChart, PencilLine, Plus } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { openValue } from '#/accounts/open'
import { performanceQuery } from '#/accounts/queries'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { HeadMain } from '#/nav/HeadMain'
import { PageEnd } from '#/nav/PageEnd'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { History } from './History'
import { PeaFacts, SecuritiesFacts } from './Facts'
import { Lines } from './Lines'
import { MoreInformation } from './More'
import { openDividends } from './open'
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

/** The value and the result, or the first value to add. */
function Summary({
  account,
  figures,
  today,
  writable,
}: {
  account: AccountDto
  figures: AccountPerformanceDto
  today: string
  writable: boolean
}) {
  if (figures.valueCents === null)
    return (
      <EmptyState icon={LineChart} title="Pas encore de valeur">
        {writable && (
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
      {writable && (
        <HeadMain
          icon={PencilLine}
          label="Mettre à jour la valeur"
          onPress={() => openValue(account.id)}
        />
      )}
      <InvestmentValue performance={figures} today={today} />
      <InvestmentResult account={account} performance={figures}>
        {account.type === 'brokerage' && (
          <PeaFacts
            account={account}
            investedCents={figures.contributionsCents}
            today={today}
          />
        )}
        {account.type === 'securities' && (
          <SecuritiesFacts accountId={account.id} />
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
  const pea = account.type === 'brokerage'
  const securities = account.type === 'securities'
  const withPositions = pea || securities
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
  return (
    <>
      <Summary
        account={account}
        figures={figures}
        today={today}
        writable={writable}
      />
      {lines && (
        <Lines
          accountId={account.id}
          securities={securities}
          data={lines}
          writable={writable}
        />
      )}
      <History performance={figures} />
      <MoreInformation
        account={account}
        valueCount={figures.snapshots.length}
      />
      <PageEnd>
        {writable && securities && figures.valueCents !== null && (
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
