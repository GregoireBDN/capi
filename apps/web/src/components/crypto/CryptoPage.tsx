import { PageHeader } from '#/components/app-shell'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  EmptyState,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CoinsIcon, PlusIcon, RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { plural } from '#/lib/plural'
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
import { AccountsCard } from './CryptoAccountsCard'
import { PortfolioSummary } from './PortfolioSummary'

/** One row per asset across every account (#295), those without price last. */
function AssetsCard({
  data,
  settling,
  now,
}: {
  data: CryptoPortfolioDto
  settling: boolean
  now: Date
}) {
  const priced = data.assets.filter((asset) => asset.valueCents !== null)
  const unpriced = data.assets.filter((asset) => asset.valueCents === null)
  const colors = new Map(
    splitParts(data.assets).map((part) => [part.key, part.color]),
  )
  const held = data.accounts.filter((account) => account.holdingCount > 0)
  const status = [
    plural(data.assets.length, 'actif'),
    held.length > 1 && `sur ${plural(held.length, 'compte')}`,
  ]
    .filter(Boolean)
    .join(' ')
  return (
    // E (#1095): the title on the page, how many at its end, then the card.
    <section aria-labelledby="crypto-assets" className="min-w-0 space-y-1.5">
      <SectionTitle
        id="crypto-assets"
        title="Actifs"
        end={
          <span className="text-muted-foreground text-sm whitespace-nowrap">
            {status}
          </span>
        }
      />
      <Card className="@container gap-4 p-3">
        {priced.length > 0 && (
          <ul aria-label="Actifs" className="space-y-0.5">
            {priced.map((asset) => (
              <AssetItem
                key={asset.assetId}
                asset={asset}
                color={colors.get(asset.assetId)}
                settling={settling}
                now={now}
              />
            ))}
          </ul>
        )}
        {unpriced.length > 0 && (
          <div className="space-y-1">
            <h3 className="text-muted-foreground px-2 text-sm font-medium">
              Sans cours
            </h3>
            <ul aria-label="Actifs sans cours" className="space-y-0.5">
              {unpriced.map((asset) => (
                <AssetItem
                  key={asset.assetId}
                  asset={asset}
                  settling={settling}
                  now={now}
                />
              ))}
            </ul>
          </div>
        )}
      </Card>
    </section>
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
                now={now}
              />
              <AssetsCard
                data={data}
                settling={pricesSettling(data, live || refresh.isPending)}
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
