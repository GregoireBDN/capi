import { Card, CardContent, cn } from '@capi/ui'
import {
  CheckIcon,
  LoaderCircleIcon,
  PencilLineIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useId } from 'react'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { InvestedBar, Tile } from '#/components/account-core'
import { todayInParis } from '#/components/dates'
import { formatCents } from '#/lib/money'
import { withoutCostText } from './pending-text'
import { staleShown } from './live-refresh'
import { formatPriceAge } from './format'
import { deltaTone } from './portfolio-view'
import { splitParts } from './wallet-assets'
import { HoldingsSplit, StatusLine } from './WalletAccount'

function SignedCents({ cents }: { cents: number }) {
  return (
    <span className={cn('whitespace-nowrap tabular-nums', deltaTone(cents))}>
      {cents > 0 ? '+' : ''}
      {formatCents(cents)}
    </span>
  )
}

/**
 * How fresh the portfolio is, in one line, then one line per thing that went
 * wrong: a wallet not read, prices not refreshed, an asset without a price.
 */
export function PortfolioStatus({
  data,
  refreshing,
  live,
  now,
}: {
  data: CryptoPortfolioDto
  /** « Actualiser » is running. */
  refreshing: boolean
  /** The live step after the stored values is running (#381). */
  live: boolean
  now: Date
}) {
  const failedWallets = data.accounts.filter(
    (account) => account.source === 'wallet' && account.sync?.failedAt,
  )
  const syncing = data.accounts.some((account) => account.sync?.syncing)
  const { totals } = data
  const busy = refreshing || live || syncing
  return (
    <div className="space-y-0.5">
      {busy ? (
        // In place of the freshness line: the same height, nothing jumps.
        <StatusLine icon={<LoaderCircleIcon className="animate-spin" />}>
          {refreshing &&
          data.walletSyncEnabled &&
          data.accounts.some((account) => account.source === 'wallet')
            ? 'Lecture des wallets et des cours…'
            : syncing && !live && !refreshing
              ? 'Lecture des wallets…'
              : 'Actualisation des cours…'}
        </StatusLine>
      ) : !data.priceApiEnabled ? (
        <StatusLine icon={<PencilLineIcon />}>
          Cours saisis à la main
        </StatusLine>
      ) : data.pricesAt ? (
        <StatusLine
          icon={
            <CheckIcon className="text-success-foreground dark:text-success" />
          }
        >
          {`Cours ${formatPriceAge(data.pricesAt, now)}`}
        </StatusLine>
      ) : null}
      {failedWallets.map((account) => (
        <StatusLine
          key={account.accountId}
          icon={<TriangleAlertIcon />}
          warning
        >
          {`${account.name} non lu : soldes de la lecture précédente.`}
        </StatusLine>
      ))}
      {staleShown(data, busy) && (
        <StatusLine icon={<TriangleAlertIcon />} warning>
          Cours non actualisés : les derniers connus sont utilisés.
        </StatusLine>
      )}
      {totals.missingPriceCount > 0 && (
        <StatusLine icon={<TriangleAlertIcon />} warning>
          {totals.missingPriceCount === 1
            ? 'Un actif sans cours connu : il ne compte pas dans le total.'
            : `${totals.missingPriceCount} actifs sans cours connu : ils ne comptent pas dans le total.`}
        </StatusLine>
      )}
    </div>
  )
}

/**
 * Top of the page (#295): what every crypto is worth together, how much it
 * moved over 24 hours, the invested amount and gain where the cost is
 * known, how fresh it is, and the split by asset.
 */
export function PortfolioSummary({
  data,
  refreshing,
  live,
  now,
}: {
  data: CryptoPortfolioDto
  refreshing: boolean
  live: boolean
  now: Date
}) {
  const id = useId()
  const { totals } = data
  // The euros waiting on the exchanges are a part of the split, never of
  // « Investi » (the owner's « A. Comme un compte », #373): what the coins
  // cost, what they are worth, what they gained.
  const parts = [
    ...splitParts(data.assets),
    ...(totals.fiatCents > 0
      ? [
          {
            key: 'fiat',
            label: 'Euros',
            valueCents: totals.fiatCents,
            color: 'var(--chart-other)',
          },
        ]
      : []),
  ]
  const splitTotal = parts.reduce((sum, part) => sum + part.valueCents, 0)
  const without = withoutCostText(totals.unknown)
  const coinsInvested =
    totals.investedCents === null
      ? null
      : totals.investedCents - totals.fiatCents
  const gain = totals.gainCents
  const year = todayInParis(now).slice(0, 4)
  const realised = totals.realised.count > 0
  return (
    <Card role="region" aria-labelledby={id} className="min-w-0">
      <CardContent
        className="@container space-y-4 pt-5"
        aria-busy={refreshing || live}
      >
        <div className="space-y-1">
          <h2 id={id} className="text-muted-foreground text-sm">
            Valeur de vos cryptos
          </h2>
          <p className="text-[clamp(1.5rem,12cqi,2.25rem)] leading-tight font-semibold whitespace-nowrap tabular-nums">
            {formatCents(totals.valueCents)}
          </p>
          {totals.change24hCents !== null && (
            <p className="text-sm">
              <SignedCents cents={totals.change24hCents} />{' '}
              <span className="text-muted-foreground">sur 24 h</span>
            </p>
          )}
        </div>
        {coinsInvested !== null && coinsInvested > 0 && gain !== null ? (
          <div className="space-y-2">
            <InvestedBar
              valueCents={coinsInvested + gain}
              investedCents={coinsInvested}
            />
            <div className="grid grid-cols-2 gap-2">
              <Tile
                label="Résultat"
                cents={gain}
                rate={gain / coinsInvested}
                className={realised ? undefined : 'col-span-2'}
              />
              {realised && (
                <Tile
                  label="Réalisé"
                  cents={totals.realised.yearCents}
                  rate={null}
                  note={`en ${year}`}
                />
              )}
            </div>
            {without && (
              <p className="text-muted-foreground text-xs">
                {without[0].toUpperCase() + without.slice(1)} : à préciser sur
                la page du compte.
              </p>
            )}
          </div>
        ) : (
          data.assets.some((asset) => asset.valueCents !== null) && (
            <p className="text-muted-foreground text-sm">
              Le prix de revient de vos cryptos n’est pas encore connu :
              précisez d’où elles viennent sur la page de chaque compte.
            </p>
          )
        )}
        <PortfolioStatus
          data={data}
          refreshing={refreshing}
          live={live}
          now={now}
        />
        {parts.length > 1 && splitTotal > 0 && (
          <HoldingsSplit parts={parts} totalCents={splitTotal} />
        )}
      </CardContent>
    </Card>
  )
}

/** A figure of an unfolded asset: its label, the figure, a note under it. */
