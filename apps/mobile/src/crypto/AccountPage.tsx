import { staleShown, walletStatus } from '@capi/shared/crypto-account'
import { pricesSettling } from '@capi/shared/crypto-portfolio'
import { syncFailed, syncFailedToast } from '@capi/shared/crypto-wallet-sync'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink, RefreshCw, TriangleAlert } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { performanceQuery } from '#/accounts/queries'
import type { AccountDto, AccountHoldingsDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { queryClient } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { toast } from '#/ui/Toast'
import { AccountEvolution } from './AccountEvolution'
import { AccountHoldings } from './AccountHoldings'
import {
  AccountResult,
  AccountValue,
  WalletStatusLines,
  Warnings,
} from './AccountSummary'
import { useHoldingsLive } from './live'
import { holdingsQuery, refreshHoldings, syncWallet } from './queries'

/** What « Actualiser » read, in a few words. */
function refreshedWords(
  result: AccountHoldingsDto,
  chains: boolean,
): { ok: boolean; text: string } {
  if (chains) {
    return syncFailed(result) && result.sync
      ? { ok: false, text: syncFailedToast(result.sync) }
      : { ok: true, text: 'Wallet synchronisé' }
  }
  return result.refreshFailed
    ? { ok: false, text: 'Cours non actualisés : le service ne répond pas.' }
    : { ok: true, text: 'Cours actualisés' }
}

/**
 * « Actualiser » (#269): a wallet's chains when the server reads them,
 * then the prices, in one request; the prices alone otherwise.
 */
function useRefresh(accountId: string, data: AccountHoldingsDto | undefined) {
  const [busy, setBusy] = useState(false)
  const chains = data?.sync?.enabled ?? false
  async function refresh() {
    setBusy(true)
    try {
      const result = await (chains
        ? syncWallet(accountId)
        : refreshHoldings(accountId))
      const { ok, text } = refreshedWords(result, chains)
      if (ok) haptic.done()
      else haptic.refused()
      toast({ text })
    } catch (failure) {
      haptic.refused()
      toast({ text: saveFailure(failure) })
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    refresh,
    /** Something can be read: the chains, or the prices of a line. */
    possible:
      data !== undefined &&
      (chains || (data.priceApiEnabled && data.holdings.length > 0)),
  }
}

/** What went wrong with the prices of typed or imported lines. */
function priceWarnings(data: AccountHoldingsDto, refreshing: boolean) {
  const missing = data.totals.missingPriceCount
  return [
    staleShown(data, refreshing) &&
      'Cours non actualisés : les derniers connus sont utilisés.',
    missing === 1 &&
      'Un avoir sans cours : la valeur du compte n’est pas mise à jour.',
    missing > 1 &&
      `${missing} avoirs sans cours : la valeur du compte n’est pas mise à jour.`,
  ].filter((text): text is string => typeof text === 'string')
}

/**
 * A crypto account (#269, #294, #366): what it is worth and how fresh that
 * is, what was invested and the result, what it holds, then its value day
 * after day. The stored values show at once, the live step follows in
 * place (#381). Adding or changing a line, a wallet's keys and an export's
 * import are still on the web.
 */
export function CryptoAccountPage({
  account,
  today,
}: {
  account: AccountDto
  today: string
}) {
  const theme = useTheme()
  const holdings = useQuery(holdingsQuery(account.id))
  const performance = useQuery(performanceQuery(account.id))
  const live = useHoldingsLive(account.id, holdings.data)
  const { busy, refresh, possible } = useRefresh(account.id, holdings.data)
  const wallet = account.cryptoSource === 'wallet'
  const writable = account.archivedAt === null

  // Fresh prices or balances: the result and the curve's live point follow.
  useEffect(() => {
    if (holdings.dataUpdatedAt)
      void queryClient.invalidateQueries({
        queryKey: performanceQuery(account.id).queryKey,
      })
  }, [account.id, holdings.dataUpdatedAt])

  if (holdings.isError && !holdings.data)
    return (
      <EmptyState
        icon={TriangleAlert}
        color={theme.bad}
        title="Avoirs indisponibles"
      >
        <Button
          label="Réessayer"
          busy={holdings.isFetching}
          onPress={() => void holdings.refetch()}
        />
      </EmptyState>
    )
  const data = holdings.data
  const figures = performance.data
  if (!data || !figures)
    return (
      <View accessibilityLabel="Chargement" style={{ gap: 12 }}>
        {[110, 200, 230].map((height) => (
          <View
            key={height}
            style={{
              height,
              borderRadius: 30,
              backgroundColor: theme.skeleton,
            }}
          />
        ))}
      </View>
    )
  const now = new Date()
  const refreshing = live || busy
  const nothingRead = data.holdings.length === 0 && !data.sync?.syncedAt
  return (
    <>
      <View style={{ gap: 14 }}>
        <AccountValue
          label={wallet ? 'Valeur du wallet' : 'Valeur'}
          valueCents={
            wallet
              ? nothingRead
                ? null
                : data.totals.valueCents
              : figures.valueCents
          }
          performance={figures}
        >
          {wallet ? (
            <WalletStatusLines
              status={walletStatus(data, { refreshing: busy, live, now })}
            />
          ) : (
            <Warnings lines={priceWarnings(data, refreshing)} />
          )}
        </AccountValue>
        {figures.valueCents !== null && (
          <AccountResult account={account} performance={figures} />
        )}
      </View>
      <AccountHoldings
        data={data}
        wallet={wallet}
        settling={pricesSettling(data, refreshing)}
        now={now}
      />
      <AccountEvolution performance={figures} today={today} />
      {writable && (
        <View style={{ gap: 8 }}>
          {possible && (
            <Button
              kind="quiet"
              icon={RefreshCw}
              label="Actualiser"
              busy={busy}
              onPress={() => void refresh()}
            />
          )}
          <Button
            kind="quiet"
            icon={ExternalLink}
            label="Modifier sur le web"
            onPress={() => openWeb(`/accounts/${account.id}`)}
          />
        </View>
      )}
    </>
  )
}
