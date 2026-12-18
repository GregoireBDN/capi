import { PageHeader } from '#/components/app-shell'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  EmptyState,
  ItemRow,
  Meter,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CoinsIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { AddCryptoSheet } from './AddCryptoSheet'
import { AssetItem } from './AssetItem'
import { holdingErrorMessage } from './errors'
import { pricesSettling, useLiveRefresh } from './live-refresh'
import {
  afterHoldingsChanged,
  cryptoKeys,
  cryptoPortfolioQuery,
  refreshPortfolio,
} from './queries'
import { PortfolioSkeleton } from './skeletons'
import { shareText, splitParts } from './wallet-assets'
import { AssetBadge } from './AssetBadge'
import { PortfolioChips } from './PortfolioChips'
import { AccountsCard } from './CryptoAccountsCard'
import { CryptoCurve } from './CryptoCurve'
import { PortfolioSummary } from './PortfolioSummary'

/**
 * One card per asset across every account (#295), each with its share of
 * the total as a bar, the euros waiting on the exchanges as the last one,
 * those without a price after them (« C · Les actifs d'abord », #1095);
 * then how fresh the prices are, and a pill only when something is wrong.
 */
function AssetsCard({
  data,
  settling,
  refreshing,
  live,
  now,
}: {
  data: CryptoPortfolioDto
  settling: boolean
  refreshing: boolean
  live: boolean
  now: Date
}) {
  const priced = data.assets.filter((asset) => asset.valueCents !== null)
  const unpriced = data.assets.filter((asset) => asset.valueCents === null)
  const colors = new Map(
    splitParts(data.assets).map((part) => [part.key, part.color]),
  )
  const fiat = data.totals.fiatCents
  const totalCents =
    priced.reduce((sum, asset) => sum + asset.valueCents!, 0) +
    Math.max(0, fiat)
  const item = (asset: CryptoPortfolioDto['assets'][number]) => (
    <AssetItem
      key={asset.assetId}
      asset={asset}
      color={colors.get(asset.assetId)}
      totalCents={totalCents}
      settling={settling}
      now={now}
    />
  )
  return (
    <section
      aria-label="Actifs"
      aria-busy={refreshing || live}
      className="min-w-0 space-y-4"
    >
      <ul aria-label="Actifs" className="space-y-2">
        {priced.map(item)}
        {fiat > 0 && <FiatItem cents={fiat} totalCents={totalCents} />}
        {unpriced.map(item)}
      </ul>
      <PortfolioChips
        data={data}
        refreshing={refreshing}
        live={live}
        now={now}
      />
    </section>
  )
}

/** The euros waiting on the exchanges, a part of the whole like a coin. */
function FiatItem({
  cents,
  totalCents,
}: {
  cents: number
  totalCents: number
}) {
  return (
    <li className="glass-card @container rounded-2xl p-1">
      <ItemRow
        className="gap-2 @min-[400px]:gap-3"
        leading={<AssetBadge symbol="€" color="var(--chart-other)" />}
        title="Euros"
        meter={
          <Meter
            value={Math.max(0.02, cents / totalCents)}
            max={1}
            color="var(--chart-other)"
          />
        }
        subtitle={
          <span className="tabular-nums">{shareText(cents, totalCents)}</span>
        }
        amount={formatWholeEuros(cents)}
      />
    </li>
  )
}

/**
 * One account: its name and value on one line, how fresh it is (and what
 * to do) on the next, at the card's full width so nothing is cut (#295).
 */
export function CryptoPage() {
  const queryClient = useQueryClient()
  // Stored values at once (#381; from the cache when coming back), then
  // the live step: due prices and wallet syncs, in place.
  const portfolio = useQuery(cryptoPortfolioQuery)
  const live = useLiveRefresh({
    target: 'portfolio',
    queryKey: cryptoKeys.portfolio,
    data: portfolio.data,
    run: () => refreshPortfolio('auto'),
  })
  const [adding, setAdding] = useState(false)
  const now = new Date()

  const refresh = useMutation({
    mutationFn: refreshPortfolio,
    onSuccess: async (result) => {
      queryClient.setQueryData(cryptoKeys.portfolio, result)
      const failedWallet = result.accounts.some(
        (account) => account.source === 'wallet' && account.sync?.failedAt,
      )
      if (result.refreshFailed) {
        toast.error('Cours non actualisés : le service ne répond pas.')
      } else if (failedWallet) {
        toast.error(
          'Un wallet n’a pas pu être lu : ses soldes précédents restent.',
        )
      } else toast.success('Cryptos actualisées')
      await afterHoldingsChanged(queryClient)
    },
    onError: (error) => toast.error(holdingErrorMessage(error)),
  })

  const data = portfolio.data
  const accounts = data?.accounts ?? []
  const canRefresh =
    data !== undefined &&
    (data.priceApiEnabled ||
      (data.walletSyncEnabled &&
        accounts.some((account) => account.source === 'wallet')))

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Crypto"
        // A row of the Comptes list since #713: « ‹ Comptes » back to it.
        back={{ label: 'Comptes', to: ROUTES.accounts }}
        description="Vos cryptos, toutes plateformes et wallets confondus."
        actions={
          // While the first answer comes, « Ajouter » is there already.
          data !== undefined && accounts.length === 0
            ? []
            : [
                ...(canRefresh
                  ? [
                      {
                        label: 'Actualiser',
                        icon: <RefreshCwIcon />,
                        loading: refresh.isPending,
                        onSelect: () => refresh.mutate(),
                      },
                    ]
                  : []),
                {
                  // Named in full: it is an item of the page's « ⋮ » (#386).
                  label: 'Ajouter des cryptos',
                  icon: <CoinsIcon />,
                  primary: true,
                  onSelect: () => setAdding(true),
                },
              ]
        }
      />

      {portfolio.isPending && <PortfolioSkeleton />}

      {portfolio.isError && (
        <Alert variant="destructive">
          <AlertTitle>Impossible de charger vos cryptos.</AlertTitle>
          <AlertDescription>
            <Button size="sm" outline onClick={() => void portfolio.refetch()}>
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {data && accounts.length === 0 && (
        <EmptyState
          variant="page"
          icon={<CoinsIcon />}
          tone="var(--chart-4)"
          title="Pas encore de crypto"
          actions={
            <Button iconStart={<PlusIcon />} onClick={() => setAdding(true)}>
              Ajouter des cryptos
            </Button>
          }
        />
      )}

      {data && accounts.length > 0 && (
        <>
          {data.assets.length > 0 ? (
            <>
              <PortfolioSummary
                data={data}
                refreshing={refresh.isPending}
                live={live}
              />
              <CryptoCurve />
              <AssetsCard
                data={data}
                settling={pricesSettling(data, live || refresh.isPending)}
                refreshing={refresh.isPending}
                live={live}
                now={now}
              />
            </>
          ) : (
            <Card>
              <CardContent className="pt-5">
                <EmptyState
                  variant="inline"
                  icon={<CoinsIcon />}
                  tone="var(--chart-4)"
                  title="Pas encore d’avoir"
                />
              </CardContent>
            </Card>
          )}
          <AccountsCard data={data} now={now} onAdd={() => setAdding(true)} />
        </>
      )}

      {data && (
        <AddCryptoSheet
          open={adding}
          onOpenChange={setAdding}
          accounts={accounts}
          priceApiEnabled={data.priceApiEnabled}
        />
      )}
    </div>
  )
}
