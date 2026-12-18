import {
  Badge,
  Fact,
  FactList,
  formatSignedPercent,
  ItemRow,
  Meter,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { useId, useState } from 'react'
import type { PortfolioAssetDto } from '#/api/types.gen'
import { accountLinkSearch } from '#/components/account-core'
import {
  formatCents,
  formatSignedWholeEuros,
  formatWholeEuros,
} from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { AssetBadge } from './AssetBadge'
import { assetColor } from './asset-colors'
import { formatPrice, formatPriceAge, formatQuantity } from './format'
import { coins } from './pending-text'
import { deltaTone } from './portfolio-view'
import { shareText } from './wallet-assets'

/** One asset across accounts; its accounts, price and cost fold under it. */
export function AssetItem({
  asset,
  color,
  share,
  settling,
  now,
}: {
  asset: PortfolioAssetDto
  color?: string
  /** Its share of every crypto and the euros, filled behind its row. */
  share: number | null
  /** The live step is due or running: a stale price is not news yet. */
  settling: boolean
  now: Date
}) {
  const [open, setOpen] = useState(false)
  const detailsId = useId()
  const barColor = color ?? assetColor(asset.symbol) ?? 'var(--chart-other)'
  const gain = asset.investedCents === null ? null : asset.gainCents
  const label = [
    asset.name,
    asset.valueCents === null ? 'sans cours' : formatCents(asset.valueCents),
    `${formatQuantity(asset.quantity)} ${asset.symbol}`,
    gain !== null && `${formatSignedWholeEuros(gain)} depuis l’achat`,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    // One card per asset: name over how many, value over what it gained
    // since bought; no share or 24 h percentages written (of what?).
    <li className="glass-card @container rounded-2xl">
      {/* « H · Rangées vives » (the owner, #1095): the row filled with its
          coin's colour as far as its share, like the dashboard's budgets. */}
      <div className="relative isolate rounded-2xl p-1">
        {share !== null && (
          <Meter
            variant="backdrop"
            value={share}
            max={1}
            color={barColor}
            label={`Part de ${asset.name}`}
          />
        )}
        <ItemRow
          aria-label={label}
          aria-controls={detailsId}
          open={open}
          onClick={() => setOpen(!open)}
          className="relative gap-2 @min-[400px]:gap-3"
          leading={
            // On the fill, the badge sits on a white disc (like a budget's icon).
            <span className="bg-card hidden rounded-full p-[3px] @[12rem]:grid">
              <AssetBadge symbol={asset.symbol} color={color} />
            </span>
          }
          title={asset.name}
          subtitle={
            <span className="tabular-nums">
              {formatQuantity(asset.quantity)} {asset.symbol}
            </span>
          }
          amount={
            asset.valueCents === null ? (
              <span className="text-muted-foreground text-xs font-normal">
                sans cours
              </span>
            ) : (
              formatWholeEuros(asset.valueCents)
            )
          }
          amountNote={
            gain !== null && (
              <span className={deltaTone(gain)}>
                {formatSignedWholeEuros(gain)}
              </span>
            )
          }
        />
      </div>
      {/* Unfolded: where it is, each account as a bar of its share of the
          asset, then the price, what was invested and the result. */}
      <div
        id={detailsId}
        hidden={!open}
        className="mb-3 space-y-3 px-2 pt-1 text-xs @[12rem]:pl-[52px]"
      >
        <ul aria-label={`Où est ${asset.symbol}`} className="space-y-1">
          {asset.places.map((place) => (
            <PlaceLine
              key={place.accountId}
              asset={asset}
              place={place}
              barColor={barColor}
            />
          ))}
        </ul>
        <AssetFacts asset={asset} settling={settling} now={now} />
      </div>
    </li>
  )
}

/** An account holding the asset: its share as a bar; opens the account. */
function PlaceLine({
  asset,
  place,
  barColor,
}: {
  asset: PortfolioAssetDto
  place: PortfolioAssetDto['places'][number]
  barColor: string
}) {
  const share =
    asset.valueCents && place.valueCents !== null && asset.places.length > 1
      ? place.valueCents / asset.valueCents
      : null
  return (
    <li key={place.accountId}>
      <ItemRow
        asChild
        className="-mx-2 py-1.5"
        title={place.name}
        amount={place.valueCents === null ? '—' : formatCents(place.valueCents)}
        meter={
          share !== null && (
            <Meter value={Math.max(0.02, share)} max={1} color={barColor} />
          )
        }
        subtitle={
          <span className="tabular-nums">
            {formatQuantity(place.quantity)} {asset.symbol}
          </span>
        }
        amountNote={
          share !== null && (
            <>
              {shareText(place.valueCents!, asset.valueCents!)}
              <span className="sr-only"> de vos {asset.symbol}</span>
            </>
          )
        }
      >
        <Link
          to={ROUTES.account}
          params={{ accountId: place.accountId }}
          search={accountLinkSearch('crypto')}
        />
      </ItemRow>
    </li>
  )
}

/** Price, what was invested and the result, then what they leave out. */
function AssetFacts({
  asset,
  settling,
  now,
}: {
  asset: PortfolioAssetDto
  settling: boolean
  now: Date
}) {
  return (
    <>
      {asset.priceEur !== null && asset.priceFetchedAt !== null && (
        // One figure per line on a phone (amounts can be long), three
        // abreast once the row has room; what was invested first.
        <>
          {(asset.investedCents === null || asset.gainCents === null) &&
            asset.valueCents !== null && (
              <p className="text-muted-foreground">
                Coût inconnu : à préciser sur la page du compte.
              </p>
            )}
          <FactList layout="tiles">
            <ResultFacts asset={asset} />
            <Fact
              label="Cours"
              note={
                <>
                  {asset.priceSource === 'manual' ? 'manuel, ' : ''}
                  {formatPriceAge(asset.priceFetchedAt, now)}
                  {asset.priceStale && !settling && (
                    <Badge variant="warning" outline className="ml-1.5">
                      Non à jour
                    </Badge>
                  )}
                </>
              }
            >
              {formatPrice(asset.priceEur)}
            </Fact>
          </FactList>
        </>
      )}
      <AssetNotes asset={asset} />
    </>
  )
}

/** What was invested and the result, when the cost is known. */
function ResultFacts({ asset }: { asset: PortfolioAssetDto }) {
  const invested = asset.investedCents
  const gain = asset.gainCents
  if (invested === null || gain === null) return null
  return (
    <>
      <Fact label="Investi">{formatCents(invested)}</Fact>
      <Fact
        label="Résultat"
        valueClassName={deltaTone(gain)}
        note={
          invested > 0 ? (
            <span className={deltaTone(gain)}>
              {formatSignedPercent(gain / invested)}
            </span>
          ) : undefined
        }
      >
        {gain > 0 ? '+' : ''}
        {formatCents(gain)}
      </Fact>
    </>
  )
}

/** What the figures leave out: coins of unknown cost, no price. */
function AssetNotes({ asset }: { asset: PortfolioAssetDto }) {
  return (
    <>
      {asset.valueCents !== null &&
        asset.investedCents !== null &&
        /[1-9]/.test(asset.unknownQuantity) && (
          <p className="text-muted-foreground tabular-nums">
            Dont{' '}
            {coins({
              quantity: asset.unknownQuantity,
              symbol: asset.symbol,
            })}{' '}
            sans coût connu, hors résultat
          </p>
        )}
      {asset.valueCents === null && (
        <p className="text-muted-foreground">
          {asset.priceable
            ? 'Pas encore de cours : il ne compte pas dans le total.'
            : 'Jeton sans cours : il ne compte pas dans le total.'}
        </p>
      )}
    </>
  )
}
