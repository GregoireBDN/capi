import { formatSignedRate } from '@capi/shared/accounts'
import {
  formatPrice,
  formatPriceAge,
  formatQuantity,
} from '@capi/shared/crypto-format'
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
import { ChevronDown } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { View } from 'react-native'
import type { PortfolioAssetDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Meter, MeterBackdrop } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { CoinLogo } from './CoinLogo'

const RADIUS = 30
const LOGO = 44
/** Under 360 points the logo gives its room to the figures. */
const SMALL_LOGO = 38

/** A gain in green, a loss in the chart's own tone, zero plain. */
export const gainColor = (cents: number, theme: Theme) =>
  cents > 0 ? theme.good : cents < 0 ? theme.bad : theme.muted

/**
 * A card filled with its coin's colour as far as its share of the whole
 * (the owner's « H · Rangées vives », #1095): the coin's logo, a name over
 * a short line, a figure over a note.
 */
function VividCard({
  share,
  color,
  symbol,
  name,
  line,
  amount,
  note,
  small,
  mark,
}: {
  share: number | null
  color: string
  symbol: string
  name: string
  line: string
  amount: ReactNode
  note?: ReactNode
  small: boolean
  mark?: ReactNode
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 68,
        borderRadius: RADIUS,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: RADIUS,
          overflow: 'hidden',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 11,
          paddingVertical: 10,
          paddingLeft: 11,
          paddingRight: 14,
        }}
      >
        {share !== null && (
          <MeterBackdrop radius={RADIUS} value={share} max={1} color={color} />
        )}
        <CoinLogo
          symbol={symbol}
          color={color}
          size={small ? SMALL_LOGO : LOGO}
        />
        <View style={{ flex: 1 }}>
          <T weight={600} numberOfLines={1}>
            {name}
          </T>
          <T
            size={16.5}
            color={theme.muted}
            tabular
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {line}
          </T>
        </View>
        <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
          {amount}
          {note}
        </View>
        {mark}
      </View>
    </View>
  )
}

/** A card's figure, written already. */
function Figure({ children }: { children: string }) {
  return (
    <T
      weight={600}
      tabular
      numberOfLines={1}
      maxFontSizeMultiplier={TIGHT_TEXT}
    >
      {children}
    </T>
  )
}

/**
 * One asset across accounts (#295): its name over how many, its value over
 * what it gained since bought. A tap unfolds where it is, each account as a
 * bar of its share of the asset, then what was invested, the result and the
 * price.
 */
export function AssetCard({
  asset,
  color,
  share,
  settling,
  now,
  small,
  onPlace,
}: {
  asset: PortfolioAssetDto
  color: string
  /** Its share of every crypto and the euros, filled behind its row. */
  share: number | null
  /** The live step is due or running: a stale price is not news yet. */
  settling: boolean
  now: Date
  small: boolean
  /** An account holding it was tapped. */
  onPlace: (accountId: string) => void
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const gain = assetGain(asset)
  return (
    <View>
      <Press
        sink={0.98}
        accessibilityLabel={assetLabel(asset)}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic.key()
          setOpen(!open)
        }}
      >
        <VividCard
          share={share}
          color={color}
          symbol={asset.symbol}
          name={asset.name}
          line={`${formatQuantity(asset.quantity)} ${asset.symbol}`}
          small={small}
          amount={
            asset.valueCents === null ? (
              <T size={16.5} color={theme.muted}>
                sans cours
              </T>
            ) : (
              <Figure>{formatWholeEuros(asset.valueCents)}</Figure>
            )
          }
          note={
            gain !== null && (
              <T
                size={16.5}
                tabular
                color={gainColor(gain, theme)}
                maxFontSizeMultiplier={TIGHT_TEXT}
              >
                {formatSignedWholeEuros(gain)}
              </T>
            )
          }
          mark={
            <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
              <ChevronDown size={20} color={theme.muted} />
            </View>
          }
        />
      </Press>
      {open && (
        <View
          style={{
            gap: 12,
            paddingTop: 12,
            paddingBottom: 6,
            paddingLeft: small ? 8 : 22,
            paddingRight: 8,
          }}
        >
          <View>
            {asset.places.map((place) => (
              <PlaceLine
                key={place.accountId}
                asset={asset}
                place={place}
                color={color}
                onPress={() => onPlace(place.accountId)}
              />
            ))}
          </View>
          <AssetFacts asset={asset} settling={settling} now={now} />
        </View>
      )}
    </View>
  )
}

/** The euros waiting on the exchanges, a card like a coin's. */
export function FiatCard({
  cents,
  share,
  small,
}: {
  cents: number
  share: number | null
  small: boolean
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={`Euros en attente, ${formatWholeEuros(cents)}`}
    >
      <VividCard
        share={share}
        color={theme.chartOther}
        symbol="€"
        name="Euros"
        line="en attente"
        small={small}
        amount={<Figure>{formatWholeEuros(cents)}</Figure>}
      />
    </View>
  )
}

/** An account holding the asset: its share as a bar; opens the account. */
function PlaceLine({
  asset,
  place,
  color,
  onPress,
}: {
  asset: PortfolioAssetDto
  place: PortfolioAssetDto['places'][number]
  color: string
  onPress: () => void
}) {
  const theme = useTheme()
  const share = placeShare(asset, place)
  const value = place.valueCents === null ? '—' : formatCents(place.valueCents)
  const quantity = `${formatQuantity(place.quantity)} ${asset.symbol}`
  const part =
    share !== null && place.valueCents !== null && asset.valueCents !== null
      ? shareText(place.valueCents, asset.valueCents)
      : null
  return (
    <Press
      sink={0.98}
      accessibilityLabel={[
        place.name,
        value,
        quantity,
        part && `${part} de vos ${asset.symbol}`,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={{
        minHeight: 44,
        justifyContent: 'center',
        gap: 5,
        paddingVertical: 6,
      }}
    >
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <T size={17} weight={500} numberOfLines={1} style={{ flex: 1 }}>
          {place.name}
        </T>
        <T size={17} weight={600} tabular maxFontSizeMultiplier={TIGHT_TEXT}>
          {value}
        </T>
      </View>
      {share !== null && (
        <Meter value={Math.max(0.02, share)} max={1} color={color} height={7} />
      )}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <T
          size={15}
          color={theme.muted}
          tabular
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {quantity}
        </T>
        {part && (
          <T size={15} color={theme.muted} tabular>
            {part}
          </T>
        )}
      </View>
    </Press>
  )
}

/** One figure a line: its name, the figure, a few words under it. */
export function Fact({
  label,
  value,
  color,
  note,
}: {
  label: string
  value: string
  color?: string
  note?: ReactNode
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{
        flexDirection: 'row',
        gap: 12,
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: theme.fill,
      }}
    >
      <T size={16.5} color={theme.muted} style={{ flex: 1 }}>
        {label}
      </T>
      <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
        <T
          size={17}
          weight={600}
          tabular
          color={color}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {value}
        </T>
        {note}
      </View>
    </View>
  )
}

/** A few muted words: what a figure leaves out, how old a price is. */
export function Words({
  children,
  color,
}: {
  children: string
  color?: string
}) {
  const theme = useTheme()
  return (
    <T size={15} color={color ?? theme.muted} tabular>
      {children}
    </T>
  )
}

/** What was invested and the result, when the cost is known. */
function ResultFacts({ asset }: { asset: PortfolioAssetDto }) {
  const theme = useTheme()
  const invested = asset.investedCents
  const gain = asset.gainCents
  if (invested === null || gain === null)
    return asset.valueCents === null ? null : (
      <Words>Coût inconnu : à préciser sur la page du compte.</Words>
    )
  return (
    <>
      <Fact label="Investi" value={formatCents(invested)} />
      <Fact
        label="Résultat"
        value={`${gain > 0 ? '+' : ''}${formatCents(gain)}`}
        color={gain === 0 ? undefined : gainColor(gain, theme)}
        note={
          invested > 0 && (
            <Words color={gainColor(gain, theme)}>
              {formatSignedRate(gain / invested)}
            </Words>
          )
        }
      />
    </>
  )
}

/** The price, how old it is, and whether that is news. */
function PriceFact({
  asset,
  price,
  fetchedAt,
  settling,
  now,
}: {
  asset: PortfolioAssetDto
  price: string
  fetchedAt: string
  settling: boolean
  now: Date
}) {
  const theme = useTheme()
  const stale = asset.priceStale && !settling
  return (
    <Fact
      label="Cours"
      value={formatPrice(price)}
      note={
        <Words color={stale ? theme.amber : undefined}>
          {[
            asset.priceSource === 'manual' && 'manuel',
            formatPriceAge(fetchedAt, now),
            stale && 'non à jour',
          ]
            .filter(Boolean)
            .join(', ')}
        </Words>
      }
    />
  )
}

/** What was invested, the result and the price, then what they leave out. */
function AssetFacts({
  asset,
  settling,
  now,
}: {
  asset: PortfolioAssetDto
  settling: boolean
  now: Date
}) {
  const unknown = unknownCostNote(asset)
  const unpriced = unpricedNote(asset)
  return (
    <View style={{ gap: 8 }}>
      {asset.priceEur !== null && asset.priceFetchedAt !== null && (
        <>
          <ResultFacts asset={asset} />
          <PriceFact
            asset={asset}
            price={asset.priceEur}
            fetchedAt={asset.priceFetchedAt}
            settling={settling}
            now={now}
          />
        </>
      )}
      {unknown !== null && <Words>{unknown}</Words>}
      {unpriced !== null && <Words>{unpriced}</Words>}
    </View>
  )
}
