import { Badge, Fact, FactList, formatSignedPercent, ItemRow } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { useId, useState } from 'react'
import type { PortfolioAssetDto } from '#/api/types.gen'
import { accountLinkSearch } from '#/components/account-core'
import { formatCents } from '#/lib/money'
import { plural } from '#/lib/plural'
import { ROUTES } from '#/lib/routes'
import { AssetBadge } from './AssetBadge'
import { assetColor } from './asset-colors'
import { formatPrice, formatPriceAge, formatQuantity } from './format'
import { coins } from './pending-text'
import { changePercentText, deltaTone } from './portfolio-view'
import { shareText } from './wallet-assets'

/** One asset across accounts; its accounts, price and cost fold under it. */
export function AssetItem({
  asset,
  color,
  settling,
  now,
}: {
  asset: PortfolioAssetDto
  color?: string
  /** The live step is due or running: a stale price is not news yet. */
  settling: boolean
  now: Date
}) {
  const [open, setOpen] = useState(false)
  const detailsId = useId()
  const where =
    asset.places.length > 1
      ? plural(asset.places.length, 'compte')
      : asset.places[0]?.name
  const subtitle = [`${formatQuantity(asset.quantity)} ${asset.symbol}`, where]
    .filter(Boolean)
    .join(' · ')
  const change = asset.change24hPercent
  const label = [
    asset.name,
    asset.valueCents === null ? 'sans cours' : formatCents(asset.valueCents),
    subtitle,
    change !== null && `${changePercentText(change)} sur 24 h`,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <li>
      <ItemRow
        aria-label={label}
        aria-controls={detailsId}
        open={open}
        onClick={() => setOpen(!open)}
        className="gap-2 @min-[400px]:gap-3"
        leading={<AssetBadge symbol={asset.symbol} color={color} />}
        title={asset.name}
        subtitle={
          <span className="tabular-nums">
            {formatQuantity(asset.quantity)} {asset.symbol}
            {/* Where it is only when the row has room: unfolded, it says. */}
            {where && (
              <span className="hidden @min-[400px]:inline"> · {where}</span>
            )}
          </span>
        }
        amount={
          asset.valueCents === null ? (
            <span className="text-muted-foreground text-xs font-normal">
              sans cours
            </span>
          ) : (
            formatCents(asset.valueCents)
          )
        }
        amountNote={
          change !== null && (
            <span className={deltaTone(Number(change))}>
              {changePercentText(change)}
            </span>
          )
        }
      />
      {/* Unfolded (owner, 20 Nov: « plus visuel »): each account as a bar
          of its share of the asset, then the price, what was invested and
          the result as tiles. */}
      {/* Unfolded (owner, 20 Nov: « plus visuel »): each account as a bar
          of its share of the asset, then the price, what was invested and
          the result as tiles. */}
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
              barColor={
                color ?? assetColor(asset.symbol) ?? 'var(--chart-other)'
              }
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
            <span
              aria-hidden
              className="bg-muted block h-1.5 overflow-hidden rounded-full"
            >
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${Math.max(2, Math.round(share * 100))}%`,
                  background: barColor,
                }}
              />
            </span>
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
