import { holdsTitles } from '@capi/shared/accounts'
import { useQuery } from '@tanstack/react-query'
import { Coins, LineChart, PencilLine, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { openValue } from '#/accounts/open'
import { performanceQuery } from '#/accounts/queries'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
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

/**
 * The account's actions, under its last block (the app has no « ⋮ »): the
 * value of a life insurance or employee savings, from each statement. A PEA
 * or a compte-titres has none to type (#1955): its titles are added above.
 */
function Keys({ account }: { account: AccountDto }) {
  return (
    <View style={{ gap: 8 }}>
      {!holdsTitles(account.type) && (
        <Button
          icon={PencilLine}
          label="Mettre à jour la valeur"
          onPress={() => openValue(account.id)}
        />
      )}
      {account.type === 'securities' && (
        <Button
          kind="quiet"
          icon={Coins}
          label="Ajouter un dividende"
          onPress={() => openDividends(account.id, true)}
        />
      )}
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
 * compte-titres, its « Historique », « Plus d’informations », then its
 * actions. An archived account only shows.
 */
export function InvestmentPage({
  account,
  today,
}: {
  account: AccountDto
  today: string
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
          today={today}
          writable={writable}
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
      {writable && valued && <Keys account={account} />}
    </>
  )
}
