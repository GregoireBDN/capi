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
  assetGain,
  assetLabel,
  placeShare,
  shareText,
  unknownCostNote,
  unpricedNote,
} from '@capi/shared/crypto-portfolio'
import {
  formatCents,
  formatSignedWholeEuros,
  formatWholeEuros,
} from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { VividCard } from '#/components/shared'
import { CoinLogo } from './CoinLogo'
import { assetColor } from '@capi/shared/crypto-colors'
import {
  formatPrice,
  formatPriceAge,
  formatQuantity,
} from '@capi/shared/crypto-format'
import { deltaTone } from './portfolio-view'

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
  const gain = assetGain(asset)
  const label = assetLabel(asset)
  return (
    // One card per asset: name over how many, value over what it gained
    // since bought; no share or 24 h percentages written (of what?).
    <li className="@container">
      {/* « H · Rangées vives » (the owner, #1095): the row filled with its
          coin's colour as far as its share, like the dashboard's budgets;
          unfolded, its details open under the card. */}
      <VividCard
        value={share}
        color={barColor}
        label={`Part de ${asset.name}`}
        className="p-1"
      >
        <ItemRow
          aria-label={label}
          aria-controls={detailsId}
          open={open}
          onClick={() => setOpen(!open)}
          className="relative gap-2 @min-[400px]:gap-3"
          leading={
            // The coin large, ringed in the card's colour on the fill.
            <CoinLogo
              symbol={asset.symbol}
              color={color}
              className="hidden size-[38px] @[12rem]:block @min-[330px]:size-[44px]"
            />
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
      </VividCard>
      {/* Unfolded: where it is, each account as a bar of its share of the
          asset, then the price, what was invested and the result. */}
      <div
        id={detailsId}
        hidden={!open}
        className="mb-3 space-y-3 px-2 pt-3 text-xs @[12rem]:pl-[60px]"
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
  const share = placeShare(asset, place)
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
  const unknown = unknownCostNote(asset)
  const unpriced = unpricedNote(asset)
  return (
    <>
      {unknown !== null && (
        <p className="text-muted-foreground tabular-nums">{unknown}</p>
      )}
      {unpriced !== null && <p className="text-muted-foreground">{unpriced}</p>}
    </>
  )
}
