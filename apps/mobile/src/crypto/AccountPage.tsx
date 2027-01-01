import { QUESTIONS } from '@capi/shared/questions'
import { ask } from '#/lib/ask'
import { staleShown, walletStatus } from '@capi/shared/crypto-account'
import { statementPlace } from '@capi/shared/crypto-add'
import { cryptoAddAccounts } from '@capi/shared/crypto-add-account'
import { pricesSettling } from '@capi/shared/crypto-portfolio'
import { syncFailed, syncFailedToast } from '@capi/shared/crypto-wallet-sync'
import { useQuery } from '@tanstack/react-query'
import { FileUp, Link2, RefreshCw, TriangleAlert } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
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
import { HeadMain } from '#/nav/HeadMain'
import { PageEnd } from '#/nav/PageEnd'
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
  ask({
    question: QUESTIONS.typedHolding(line.symbol),
    run: () => void remove(),
  })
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

/** The page's rare keys, its own last. */
function Keys({
  account,
  refresh,
}: {
  account: AccountDto
  refresh: ReturnType<typeof useRefresh>
}) {
  const source = account.cryptoSource ?? 'manual'
  const takesStatements = cryptoAddAccounts([account]).some(statementPlace)
  return (
    <>
      {source !== 'wallet' && refresh.possible && (
        <Button
          kind="card"
          icon={RefreshCw}
          label="Actualiser"
          busy={refresh.busy}
          onPress={() => void refresh.refresh()}
        />
      )}
      {source === 'manual' && (
        <Button
          kind="card"
          icon={Link2}
          label="Changer de source"
          onPress={() => openAddCrypto(account.id)}
        />
      )}
      {takesStatements && (
        <Button
          kind="card"
          icon={FileUp}
          label="Ajouter un relevé"
          onPress={() => openAddCrypto(account.id)}
        />
      )}
    </>
  )
}

/**
 * A crypto account (#269, #294, #366): what it is worth and how fresh that
 * is, what was invested and the result, « À préciser », what it holds, its
 * value day after day, then its movements. The stored values show at once,
 * the live step follows in place (#381). A line typed by hand opens its
 * editor, a wallet's keys and tokens their panels, a platform's next
 * statement « Ajouter des cryptos » (#1954).
 */
export function CryptoAccountPage({
  account,
  today,
  edit,
}: {
  account: AccountDto
  today: string
  /** « Modifier le compte », the page's last key. */
  edit: ReactNode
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
      {writable && account.cryptoSource === 'wallet' && refresh.possible && (
        <HeadMain
          icon={RefreshCw}
          label="Actualiser"
          busy={refresh.busy}
          onPress={() => void refresh.refresh()}
        />
      )}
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
      <PageEnd>
        {writable && <Keys account={account} refresh={refresh} />}
        {edit}
      </PageEnd>
    </>
  )
}
