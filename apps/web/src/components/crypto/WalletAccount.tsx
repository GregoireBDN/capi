import { useRegisterPageAction } from '#/components/app-shell'
import {
  Button,
  cn,
  EmptyState,
  ItemList,
  ItemListGroup,
  ItemListRow,
  Sheet,
  SheetContent,
  Skeleton,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckIcon,
  CoinsIcon,
  KeyRoundIcon,
  LoaderCircleIcon,
  PlusIcon,
  RefreshCwIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type {
  AccountDto,
  AccountHoldingsDto,
  AccountPerformanceDto,
  WalletKeyDto,
} from '#/api/types.gen'
import {
  InvestmentSummary,
  AccountDetails,
  useMovementsDetail,
  accountKeys,
  historyPoints,
} from '#/components/account-core'
import type { AccountDetail } from '#/components/account-core'
import { plural } from '#/lib/plural'
import {
  AddWalletKeySheet,
  keyScanText,
  syncFailed,
  useWalletSync,
  WalletKeyTypeSheet,
  WalletTokenList,
} from './CryptoSourceCard'
import { holdingErrorMessage } from './errors'
import { formatPriceAge } from './format'
import {
  afterHoldingsChanged,
  cryptoKeys,
  holdingsQuery,
  refreshPrices,
  walletKeysQuery,
  walletTokensQuery,
} from './queries'
import { groupHoldings } from './wallet-assets'
import { PendingCard } from './PendingCard'
import { chainFailureText } from './wallet-sync-status'
import { pricesSettling, staleShown, useLiveRefresh } from './live-refresh'
import { RowsCardSkeleton, ValueCardSkeleton } from './skeletons'
import { EditorHeader, editorSide, SheetScroll } from '#/components/sheets'
import { keySubtitle, keyTitle } from './wallet-key-labels'
import { CryptoHistory } from './CryptoHistory'
import { WalletHoldings } from './WalletHoldings'
import { sheetClass, WalletKeySheet } from './WalletKeySheet'

export { HoldingsSplit } from './WalletHoldings'

/**
 * « Actualiser » of a wallet account (#269): reads the chains (when the
 * server syncs wallets) then the prices, in one request; without sync, the
 * prices only.
 */
export function useWalletRefresh(accountId: string) {
  const queryClient = useQueryClient()
  const holdings = useQuery({ ...holdingsQuery(accountId), enabled: false })
  const sync = useWalletSync(accountId)
  const prices = useMutation({
    mutationFn: () => refreshPrices(accountId),
    onSuccess: async (result) => {
      queryClient.setQueryData(cryptoKeys.holdings(accountId), result)
      if (result.refreshFailed) {
        toast.error('Cours non actualisés : le service ne répond pas.')
      } else toast.success('Cours actualisés')
      await afterHoldingsChanged(queryClient)
    },
    onError: (error) => toast.error(holdingErrorMessage(error)),
  })
  const syncEnabled = holdings.data?.sync?.enabled ?? false
  return {
    refresh: () => (syncEnabled ? sync.mutate() : prices.mutate()),
    isPending: sync.isPending || prices.isPending,
    /** Nothing to refresh: no sync and no price service. */
    disabled:
      holdings.data !== undefined &&
      !syncEnabled &&
      !holdings.data.priceApiEnabled,
  }
}

/* ---------------------------------------------------------------------------
 * Holdings grouped by asset
 * ------------------------------------------------------------------------- */

/* ---------------------------------------------------------------------------
 * Summary: value, change, freshness, split
 * ------------------------------------------------------------------------- */

const STATUS_LINE = 'flex items-start gap-1.5 text-sm'
const WARNING = 'text-warning-foreground dark:text-warning'

export function StatusLine({
  icon,
  warning = false,
  children,
}: {
  icon: ReactNode
  warning?: boolean
  children: ReactNode
}) {
  return (
    <p className={cn(STATUS_LINE, warning ? WARNING : 'text-muted-foreground')}>
      <span aria-hidden className="mt-0.5 shrink-0 [&_svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0">{children}</span>
    </p>
  )
}

/**
 * How fresh the balances are, in one line (#294), then one line per thing
 * that went wrong: a chain not read with its retry time, prices not
 * refreshed, an asset without a price. Never an alert block.
 */
function WalletStatusLines({
  data,
  refreshing,
  live,
  now,
}: {
  data: AccountHoldingsDto
  /** « Actualiser » is running. */
  refreshing: boolean
  /** The live step after the stored values is running (#381). */
  live: boolean
  now: Date
}) {
  const sync = data.sync
  const failed = syncFailed(data)
  const failures = failed && sync ? sync.failedChains : []
  const { totals } = data
  // A sync the live step left running in the background (#381).
  const syncing = sync?.syncing ?? false
  const busy = refreshing || live || syncing

  let freshness: ReactNode
  if (busy) {
    // In place of the freshness line: the same height, nothing jumps.
    freshness = (
      <StatusLine icon={<LoaderCircleIcon className="animate-spin" />}>
        {!sync?.enabled || (live && !refreshing && !syncing)
          ? 'Actualisation des cours…'
          : sync.syncedAt === null
            ? 'Premier scan de vos clés : il peut prendre quelques minutes.'
            : 'Lecture des chaînes…'}
      </StatusLine>
    )
  } else if (!sync?.enabled) {
    freshness = (
      <StatusLine icon={<TriangleAlertIcon />}>
        {sync?.syncedAt
          ? `Soldes lus ${formatPriceAge(sync.syncedAt, now)} · synchronisation désactivée`
          : 'Synchronisation désactivée sur ce serveur : les soldes ne sont pas lus sur la blockchain.'}
      </StatusLine>
    )
  } else if (sync.syncedAt === null) {
    freshness = (
      <StatusLine icon={<RefreshCwIcon />}>
        Jamais synchronisé : actualisez pour lire vos clés.
      </StatusLine>
    )
  } else {
    freshness = (
      <StatusLine
        icon={
          <CheckIcon className="text-success-foreground dark:text-success" />
        }
      >
        {`Soldes lus ${formatPriceAge(sync.syncedAt, now)}`}
      </StatusLine>
    )
  }

  return (
    <div className="space-y-0.5">
      {freshness}
      {failed && failures.length === 0 && (
        <StatusLine icon={<TriangleAlertIcon />} warning>
          La dernière synchronisation a échoué : soldes de la précédente.
        </StatusLine>
      )}
      {failures.length > 0 && (
        <ul aria-label="Chaînes non lues" className="space-y-0.5">
          {failures.map((failure) => (
            <li key={failure.chain}>
              <StatusLine icon={<TriangleAlertIcon />} warning>
                {chainFailureText(failure, now)}
              </StatusLine>
            </li>
          ))}
        </ul>
      )}
      {staleShown(data, busy) && (
        <StatusLine icon={<TriangleAlertIcon />} warning>
          Cours non actualisés : les derniers connus sont utilisés.
        </StatusLine>
      )}
      {totals.missingPriceCount > 0 && (
        <StatusLine icon={<TriangleAlertIcon />} warning>
          {totals.missingPriceCount === 1
            ? 'Un actif sans cours connu : la valeur du compte n’est pas mise à jour.'
            : `${totals.missingPriceCount} actifs sans cours connu : la valeur du compte n’est pas mise à jour.`}
        </StatusLine>
      )}
    </div>
  )
}

/** The split by asset as one bar, with its legend. */
function useWalletKeysDetail({
  account,
  writable,
  onTokensChanged,
}: {
  account: AccountDto
  writable: boolean
  onTokensChanged: () => void
}): { detail: AccountDetail | null; sheets: ReactNode } {
  const keys = useQuery(walletKeysQuery(account.id))
  const tokens = useQuery(walletTokensQuery(account.id))
  const [openKeyId, setOpenKeyId] = useState<string>()
  const [typing, setTyping] = useState<WalletKeyDto>()
  const [tokensOpen, setTokensOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const isMobile = useIsMobile()
  const list = keys.data ?? []
  // In the page's « ⋮ » inside the shell (#386).
  const inMenu = useRegisterPageAction(
    writable
      ? {
          label: 'Ajouter une clé',
          icon: <KeyRoundIcon />,
          onSelect: () => setAdding(true),
        }
      : null,
  )
  const evmChains = [
    ...new Set(
      list.filter((key) => key.family === 'evm').flatMap((key) => key.chains),
    ),
  ]
  const tokensText =
    tokens.data && tokens.data.length > 0
      ? tokens.data.map((token) => token.symbol).join(', ')
      : 'ETH, BNB et POL seulement'
  const rowClass = 'w-full text-left'

  const warning = list.some((key) => keyScanText(key)?.warning)
  const detail: AccountDetail | null =
    keys.isPending || list.length > 0 || writable
      ? {
          id: 'keys',
          icon: KeyRoundIcon,
          label: 'Clés et jetons',
          summary: keys.isPending
            ? undefined
            : [
                plural(list.length, 'clé', 'clés'),
                ...(tokens.data && tokens.data.length > 0
                  ? [tokens.data.map((token) => token.symbol).join(', ')]
                  : []),
              ].join(' · '),
          warning,
          description: 'Ce que le wallet lit sur la blockchain.',
          content: (
            <div className="space-y-3">
              {keys.isPending ? (
                <Skeleton className="h-12 w-full" aria-label="Chargement" />
              ) : (
                <ItemList>
                  <ItemListGroup>
                    {list.map((key) => (
                      <ItemListRow
                        key={key.id}
                        asChild
                        icon={<KeyRoundIcon />}
                        iconClassName={
                          keyScanText(key)?.warning
                            ? 'bg-warning/15 text-warning-foreground dark:text-warning'
                            : undefined
                        }
                        title={keyTitle(key)}
                        subtitle={keySubtitle(key)}
                      >
                        <button
                          type="button"
                          aria-label={`${keyTitle(key)} : ${keySubtitle(key)}`}
                          className={rowClass}
                          onClick={() => setOpenKeyId(key.id)}
                        />
                      </ItemListRow>
                    ))}
                    {evmChains.length > 0 && (
                      <ItemListRow
                        asChild
                        icon={<CoinsIcon />}
                        title="Jetons lus"
                        subtitle={tokensText}
                      >
                        <button
                          type="button"
                          aria-label={`Jetons lus : ${tokensText}`}
                          className={rowClass}
                          onClick={() => setTokensOpen(true)}
                        />
                      </ItemListRow>
                    )}
                  </ItemListGroup>
                </ItemList>
              )}
              {writable && !inMenu && (
                <Button
                  className="w-full"
                  outline
                  variant="secondary"
                  iconStart={<PlusIcon />}
                  onClick={() => setAdding(true)}
                >
                  Ajouter une clé
                </Button>
              )}
            </div>
          ),
        }
      : null
  return {
    detail,
    sheets: (
      <>
        <WalletKeySheet
          accountId={account.id}
          walletKey={list.find((key) => key.id === openKeyId)}
          removable={list.length > 1}
          writable={writable}
          onOpenChange={(open) => !open && setOpenKeyId(undefined)}
          onChangeType={(key) => {
            setOpenKeyId(undefined)
            setTyping(key)
          }}
        />
        <Sheet open={tokensOpen} onOpenChange={setTokensOpen}>
          <SheetContent
            side={editorSide(isMobile)}
            className={sheetClass(isMobile)}
          >
            <EditorHeader
              title={<>Jetons lus</>}
              description={
                <>Les jetons ERC-20 / BEP-20 lus sur les adresses du wallet.</>
              }
              className="pb-0"
            />
            <SheetScroll className="px-4 pb-6">
              <WalletTokenList
                accountId={account.id}
                writable={writable}
                chains={evmChains}
                onChanged={onTokensChanged}
              />
            </SheetScroll>
          </SheetContent>
        </Sheet>
        {writable && (
          <>
            <AddWalletKeySheet
              open={adding}
              onOpenChange={setAdding}
              accountId={account.id}
              provider={account.institution ?? undefined}
            />
            <WalletKeyTypeSheet
              accountId={account.id}
              walletKey={typing}
              onOpenChange={(open) => !open && setTyping(undefined)}
            />
          </>
        )}
      </>
    ),
  }
}

/* ---------------------------------------------------------------------------
 * Page body
 * ------------------------------------------------------------------------- */

/**
 * A wallet account's page body (#269, reworked in #294, the owner's « A.
 * Par actif »): what it holds first (value, change, freshness and the split
 * by asset), the holdings by asset, the evolution, then « Plus
 * d’informations » (#447): its movements, its keys and tokens. One column at every width, read top to bottom.
 */
export function WalletAccount({
  account,
  performance,
  writable,
  today,
  refreshing,
  onTokensChanged,
}: {
  account: AccountDto
  performance: AccountPerformanceDto
  writable: boolean
  today: string
  /** « Actualiser » is running. */
  refreshing: boolean
  /** A token added or removed: read it at once (« Actualiser »). */
  onTokensChanged: () => void
}) {
  const queryClient = useQueryClient()
  // Stored balances and prices at once (#381), then the live step: the
  // chains when due, the prices older than the TTL, in place.
  const holdings = useQuery(holdingsQuery(account.id))
  // « Plus d’informations » (#447), read before the loading states.
  const movementsDetail = useMovementsDetail(account.id)
  const keysDetail = useWalletKeysDetail({
    account,
    writable,
    onTokensChanged,
  })
  const live = useLiveRefresh({
    target: account.id,
    queryKey: cryptoKeys.holdings(account.id),
    data: holdings.data,
    run: () => refreshPrices(account.id, 'auto'),
  })
  const now = new Date()

  // Fresh prices or balances: the summary and the curve's live point follow.
  useEffect(() => {
    if (holdings.dataUpdatedAt) {
      void queryClient.invalidateQueries({
        queryKey: accountKeys.performance(account.id),
      })
    }
  }, [account.id, holdings.dataUpdatedAt, queryClient])

  if (holdings.isPending) {
    return (
      <div
        className="space-y-6"
        role="status"
        aria-busy="true"
        aria-label="Chargement du wallet"
      >
        <ValueCardSkeleton label="Valeur du wallet" bar={false} />
        <RowsCardSkeleton title="Avoirs" rows={3} />
      </div>
    )
  }
  if (holdings.isError) {
    return (
      <EmptyState
        icon={<TriangleAlertIcon />}
        tone="var(--destructive)"
        title="Avoirs indisponibles"
        actions={
          <Button onClick={() => void holdings.refetch()}>Réessayer</Button>
        }
      />
    )
  }
  const data = holdings.data
  const assets = groupHoldings(data.holdings)
  const nothingRead = data.holdings.length === 0 && !data.sync?.syncedAt

  return (
    <>
      {/* The summary of every investment account (#360). */}
      <InvestmentSummary
        account={account}
        performance={performance}
        writable={writable}
        label="Valeur du wallet"
        valueCents={nothingRead ? null : data.totals.valueCents}
        status={
          <WalletStatusLines
            data={data}
            refreshing={refreshing}
            live={live}
            now={now}
          />
        }
      />
      {/* Coins from or to somewhere the app can't see (#373). */}
      <PendingCard accountId={account.id} writable={writable} />
      <WalletHoldings
        accountId={account.id}
        data={data}
        assets={assets}
        writable={writable}
        settling={pricesSettling(data, live || refreshing)}
        now={now}
      />
      {historyPoints(performance).length > 0 && (
        <CryptoHistory performance={performance} today={today} />
      )}
      {/* Read now and then (#447): bank → exchange → Ledger with the cost
          the coins left with (#296), then the keys and tokens. */}
      <AccountDetails items={[movementsDetail, keysDetail.detail]} />
      {keysDetail.sheets}
    </>
  )
}
