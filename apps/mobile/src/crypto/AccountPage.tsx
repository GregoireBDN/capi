import { staleShown, walletStatus } from '@capi/shared/crypto-account'
import { pricesSettling } from '@capi/shared/crypto-portfolio'
import { syncFailed, syncFailedToast } from '@capi/shared/crypto-wallet-sync'
import { useQuery } from '@tanstack/react-query'
import {
  ExternalLink,
  Link2,
  Plus,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import { performanceQuery } from '#/accounts/queries'
import type {
  AccountDto,
  AccountHoldingsDto,
  AccountPerformanceDto,
  ValuedHoldingDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { queryClient } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { toast, toastFailed } from '#/ui/Toast'
import { AccountEvolution } from './AccountEvolution'
import { AccountHoldings } from './AccountHoldings'
import { MoreInformation, Pending } from './AccountMore'
import {
  AccountResult,
  AccountValue,
  WalletStatusLines,
  Warnings,
} from './AccountSummary'
import { useHoldingsLive } from './live'
import { openAddCrypto, openHolding } from './open'
import {
  afterCostChanged,
  cryptoSettingsQuery,
  holdingsQuery,
  refreshHoldings,
  removeHolding,
  syncWallet,
} from './queries'
import { radii } from '#/lib/tokens'

/** What « Actualiser » read, in a few words. */
function refreshedWords(
  result: AccountHoldingsDto,
  chains: boolean,
): { ok: boolean; text: string } {
  if (chains) {
    return syncFailed(result) && result.sync
      ? { ok: false, text: syncFailedToast(result.sync) }
      : { ok: true, text: 'Wallet à jour' }
  }
  return result.refreshFailed
    ? { ok: false, text: 'Cours pas mis à jour, réessaie plus tard' }
    : { ok: true, text: 'Cours à jour' }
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
      toast({ text, tone: ok ? 'done' : 'failed' })
    } catch (failure) {
      haptic.refused()
      toastFailed(saveFailure(failure))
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

/**
 * A wallet's line typed by hand before (#269): its balances are read on the
 * chain, so the line can only be deleted, after a question.
 */
function askDelete(accountId: string, line: ValuedHoldingDto) {
  haptic.key()
  const remove = async () => {
    try {
      await removeHolding(accountId, line.id)
      haptic.done()
      void afterCostChanged()
      toast({ text: `Crypto supprimée · ${line.symbol}` })
    } catch (failure) {
      haptic.refused()
      toastFailed(saveFailure(failure))
    }
  }
  // A browser has no such question: that build is for screenshots only.
  if (Platform.OS === 'web') return void remove()
  Alert.alert(
    `Supprimer ${line.symbol} ?`,
    'Cette ligne a été saisie à la main : les avoirs d’un wallet sont lus sur la blockchain. Elle ne pourra pas être saisie à nouveau.',
    [
      { text: 'Garder', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => void remove() },
    ],
  )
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
 * Whether lines are typed by hand here (#269): on a platform or a manual
 * account, and on a wallet the server does not read on its chains.
 */
const typedByHand = (account: AccountDto, syncOff: boolean) =>
  account.archivedAt === null && (account.cryptoSource !== 'wallet' || syncOff)

/** What a tap on a line typed by hand does, by the kind of account. */
function lineAction(account: AccountDto, syncOff: boolean) {
  if (account.archivedAt !== null) return undefined
  // A wallet's balances are read on the chain: such a line only goes.
  return typedByHand(account, syncOff)
    ? (line: ValuedHoldingDto) => openHolding(account.id, line.id)
    : (line: ValuedHoldingDto) => askDelete(account.id, line)
}

/** The value on top and how fresh it is, then what it is made of. */
function Top({
  account,
  data,
  figures,
  state,
}: {
  account: AccountDto
  data: AccountHoldingsDto
  figures: AccountPerformanceDto
  state: { busy: boolean; live: boolean; now: Date }
}) {
  const wallet = account.cryptoSource === 'wallet'
  const nothingRead = data.holdings.length === 0 && !data.sync?.syncedAt
  const walletValue = nothingRead ? null : data.totals.valueCents
  return (
    <View style={{ gap: 14 }}>
      <AccountValue
        label={wallet ? 'Valeur du wallet' : 'Valeur'}
        valueCents={wallet ? walletValue : figures.valueCents}
        performance={figures}
      >
        {wallet ? (
          <WalletStatusLines
            status={walletStatus(data, {
              refreshing: state.busy,
              live: state.live,
              now: state.now,
            })}
          />
        ) : (
          <Warnings lines={priceWarnings(data, state.live || state.busy)} />
        )}
      </AccountValue>
      {figures.valueCents !== null && (
        <AccountResult account={account} performance={figures} />
      )}
    </View>
  )
}

/** The quiet keys under the last block (no « ⋮ » in the app). */
function Keys({
  account,
  add,
  refresh,
}: {
  account: AccountDto
  /** Lines are typed by hand here, and there is one already. */
  add: boolean
  refresh: ReturnType<typeof useRefresh>
}) {
  const source = account.cryptoSource ?? 'manual'
  return (
    <View style={{ gap: 8 }}>
      {add && (
        <Button
          kind="quiet"
          icon={Plus}
          label="Ajouter un avoir"
          onPress={() => openHolding(account.id)}
        />
      )}
      {refresh.possible && (
        <Button
          kind="quiet"
          icon={RefreshCw}
          label="Actualiser"
          busy={refresh.busy}
          onPress={() => void refresh.refresh()}
        />
      )}
      {source === 'manual' && (
        <Button
          kind="quiet"
          icon={Link2}
          label="Changer de source"
          onPress={() => openAddCrypto(account.id)}
        />
      )}
      {(account.cryptoProvider === 'binance' ||
        account.cryptoProvider === 'coinbase') && (
        <Button
          kind="quiet"
          icon={ExternalLink}
          label="Importer un export sur le web"
          onPress={() => openWeb(`/accounts/${account.id}`)}
        />
      )}
    </View>
  )
}

/**
 * A crypto account (#269, #294, #366): what it is worth and how fresh that
 * is, what was invested and the result, « À préciser », what it holds, its
 * value day after day, then its movements. The stored values show at once,
 * the live step follows in place (#381). A line typed by hand opens its
 * editor, a wallet's keys and tokens their panels. Only an exchange's
 * export is imported on the web.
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
  const refresh = useRefresh(account.id, holdings.data)
  const writable = account.archivedAt === null
  const settings = useQuery(cryptoSettingsQuery)
  const syncOff = settings.data?.walletSyncEnabled === false
  const typed = typedByHand(account, syncOff)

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
  if (!data || !figures) return <Loading />
  const now = new Date()
  return (
    <>
      <Top
        account={account}
        data={data}
        figures={figures}
        state={{ busy: refresh.busy, live, now }}
      />
      <Pending accountId={account.id} writable={writable} />
      <AccountHoldings
        data={data}
        wallet={account.cryptoSource === 'wallet'}
        settling={pricesSettling(data, live || refresh.busy)}
        now={now}
        onAdd={typed ? () => openHolding(account.id) : undefined}
        onLine={lineAction(account, syncOff)}
      />
      <AccountEvolution performance={figures} today={today} />
      <MoreInformation
        accountId={account.id}
        wallet={account.cryptoSource === 'wallet'}
      />
      {writable && (
        <Keys
          account={account}
          add={typed && data.holdings.length > 0}
          refresh={refresh}
        />
      )}
    </>
  )
}
