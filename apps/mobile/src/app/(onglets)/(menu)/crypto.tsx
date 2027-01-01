import {
  assetCards,
  busyText,
  canRefresh,
  pricesSettling,
  refreshedToast,
  splitParts,
} from '@capi/shared/crypto-portfolio'
import { useQuery } from '@tanstack/react-query'
import { Coins, Plus, RefreshCw } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, useWindowDimensions, View } from 'react-native'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { Accounts } from '#/crypto/Accounts'
import { AssetCard, FiatCard } from '#/crypto/AssetCard'
import { Hero } from '#/crypto/Hero'
import { useLiveRefresh } from '#/crypto/live'
import { splitPalette } from '#/crypto/palette'
import { portfolioQuery, refreshPortfolio } from '#/crypto/queries'
import { openPage } from '#/home/open'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { openAddCrypto } from '#/crypto/open'
import { PageEnd } from '#/nav/PageEnd'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'

/** A phone this narrow drops what does not fit. */
const NARROW = 360

/** « Actualiser »: the wallets' chains, then the prices, said in a toast. */
function useRefresh() {
  const [busy, setBusy] = useState(false)
  async function refresh() {
    setBusy(true)
    try {
      const { ok, text } = refreshedToast(await refreshPortfolio())
      if (ok) haptic.done()
      else haptic.refused()
      toast({ text, tone: ok ? 'done' : 'failed' })
    } catch (failure) {
      haptic.refused()
      toastFailed(saveFailure(failure))
    } finally {
      setBusy(false)
    }
  }
  return { busy, refresh }
}

/**
 * One card per asset across every account (#295): the priced ones, the
 * euros waiting on the exchanges, then those without a price (#1095); a
 * spinner line only while prices or wallets are read.
 */
function Assets({
  data,
  refreshing,
  live,
  onPlace,
}: {
  data: CryptoPortfolioDto
  refreshing: boolean
  live: boolean
  onPlace: (accountId: string) => void
}) {
  const theme = useTheme()
  const small = useWindowDimensions().width <= NARROW
  const colors = new Map(
    splitParts(data.assets, splitPalette(theme)).map((part) => [
      part.key,
      part.color,
    ]),
  )
  const { priced, unpriced, fiatCents, shareOf } = assetCards(data)
  const settling = pricesSettling(data, live || refreshing)
  const now = new Date()
  const busy = busyText(data, refreshing, live)
  const card = (asset: CryptoPortfolioDto['assets'][number]) => (
    <AssetCard
      key={asset.assetId}
      asset={asset}
      color={colors.get(asset.assetId) ?? theme.chartOther}
      share={shareOf(asset.valueCents)}
      settling={settling}
      now={now}
      small={small}
      onPlace={onPlace}
    />
  )
  return (
    <View style={{ gap: 8 }}>
      {priced.map(card)}
      {fiatCents > 0 && (
        <FiatCard cents={fiatCents} share={shareOf(fiatCents)} small={small} />
      )}
      {unpriced.map(card)}
      {busy !== null && (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={busy}
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 8,
            paddingTop: 6,
          }}
        >
          <ActivityIndicator size="small" color={theme.muted} />
          <T size={15} color={theme.muted}>
            {busy}
          </T>
        </View>
      )}
    </View>
  )
}

/**
 * Crypto (#295): the portfolio. What every crypto is worth together and
 * how it moved, one card per asset summed over every exchange, wallet and
 * manual account, then « Où sont mes cryptos ». The stored values show at
 * once, the live step follows in place (#381).
 */
function Crypto() {
  const theme = useTheme()
  const portfolio = useQuery(portfolioQuery)
  const live = useLiveRefresh(portfolio.data)
  const { busy, refresh } = useRefresh()
  const data = portfolio.data
  const header = (
    <PageHeader
      title="Crypto"
      icon={Coins}
      back={{ label: 'Patrimoine', href: '/accounts' }}
      // Nothing followed yet: the empty page has its own key.
      main={
        data?.accounts.length === 0
          ? undefined
          : { label: 'Ajouter des cryptos', onPress: () => openAddCrypto() }
      }
    />
  )
  if (portfolio.isError && !data)
    return (
      <LoadError
        error={portfolio.error}
        busy={portfolio.isFetching}
        onRetry={() => void portfolio.refetch()}
      />
    )
  if (!data)
    return (
      <Screen>
        {header}
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 330,
            borderRadius: 28,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  if (data.accounts.length === 0)
    return (
      <Screen>
        {header}
        <EmptyState
          icon={Coins}
          color={theme.chart4}
          title="Pas encore de crypto"
        >
          <Button
            icon={Plus}
            label="Ajouter des cryptos"
            onPress={() => openAddCrypto()}
          />
        </EmptyState>
      </Screen>
    )
  const open = (accountId: string) => openPage(`/accounts/${accountId}`)
  return (
    <Screen>
      {header}
      {data.assets.length > 0 ? (
        <>
          <Hero data={data} />
          <Assets data={data} refreshing={busy} live={live} onPlace={open} />
        </>
      ) : (
        <Card>
          <EmptyState
            inline
            icon={Coins}
            color={theme.chart4}
            title="Pas encore d’avoir"
          />
        </Card>
      )}
      <Accounts accounts={data.accounts} now={new Date()} onOpen={open} />
      {canRefresh(data) && (
        <PageEnd>
          <Button
            kind="card"
            icon={RefreshCw}
            label="Actualiser"
            busy={busy}
            onPress={() => void refresh()}
          />
        </PageEnd>
      )}
    </Screen>
  )
}

export default function CryptoRoute() {
  return (
    <Gated path="/crypto">
      <Crypto />
    </Gated>
  )
}
