import { PageHeader, PageTile } from '#/components/app-shell'
import { Button, Card, CardContent, EmptyState, ItemRow } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CoinsIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import {
  assetCards,
  canRefresh,
  refreshedToast,
} from '@capi/shared/crypto-portfolio'
import { formatWholeEuros } from '@capi/shared/money'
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
import { splitParts } from './wallet-assets'
import { CoinLogo } from './CoinLogo'
import { VividCard } from '#/components/shared'
import { LoadError } from '#/components/errors'
import { PortfolioBusy } from './PortfolioBusy'
import { AccountsCard } from './CryptoAccountsCard'
import { PortfolioSummary } from './PortfolioSummary'

/**
 * One card per asset across every account (#295): name over how many,
 * value over what it gained since bought; the euros waiting on the
 * exchanges as the last one, those without a price after them (#1095);
 * a spinner line only while prices or wallets are read.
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
  const colors = new Map(
    splitParts(data.assets).map((part) => [part.key, part.color]),
  )
  const { priced, unpriced, fiatCents: fiat, shareOf } = assetCards(data)
  const item = (asset: CryptoPortfolioDto['assets'][number]) => (
    <AssetItem
      key={asset.assetId}
      asset={asset}
      color={colors.get(asset.assetId)}
      share={shareOf(asset.valueCents)}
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
        {fiat > 0 && <FiatItem cents={fiat} share={shareOf(fiat)} />}
        {unpriced.map(item)}
      </ul>
      <PortfolioBusy data={data} refreshing={refreshing} live={live} />
    </section>
  )
}

/** The euros waiting on the exchanges, a card like a coin's. */
function FiatItem({ cents, share }: { cents: number; share: number | null }) {
  return (
    <li className="@container">
      <VividCard
        value={share}
        color="var(--chart-other)"
        label="Part des euros"
        className="p-1"
      >
        <ItemRow
          className="relative gap-2 @min-[400px]:gap-3"
          leading={
            <CoinLogo
              symbol="€"
              color="var(--chart-other)"
              className="hidden size-[38px] @[12rem]:block @min-[330px]:size-[44px]"
            />
          }
          title="Euros"
          subtitle="en attente"
          amount={formatWholeEuros(cents)}
        />
      </VividCard>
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
      const { ok, text } = refreshedToast(result)
      if (ok) toast.success(text)
      else toast.error(text)
      await afterHoldingsChanged(queryClient)
    },
    onError: (error) => toast.error(holdingErrorMessage(error)),
  })

  const data = portfolio.data
  const accounts = data?.accounts ?? []
  const refreshable = data !== undefined && canRefresh(data)

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Crypto"
        // A row of the Comptes list since #713: « ‹ Comptes » back to it.
        back={{ label: 'Comptes', to: ROUTES.accounts }}
        // A tile that goes back (the owner, #1095).
        leading={<PageTile icon={<CoinsIcon />} back />}
        actions={
          // While the first answer comes, « Ajouter » is there already.
          data !== undefined && accounts.length === 0
            ? []
            : [
                ...(refreshable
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
        <LoadError
          error={portfolio.error}
          onRetry={() => portfolio.refetch()}
        />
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
