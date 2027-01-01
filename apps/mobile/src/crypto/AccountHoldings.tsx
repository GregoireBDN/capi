import {
  costLines,
  DERIVED_ORIGIN_LABELS,
  groupHoldings,
  holdingDetails,
  holdingStatus,
  holdingTitle,
  mixedOrigins,
  oldestPriceAge,
  rowAmount,
} from '@capi/shared/crypto-account'
import type { WalletAsset } from '@capi/shared/crypto-account'
import {
  formatPrice,
  formatPriceAge,
  formatQuantity,
} from '@capi/shared/crypto-format'
import { shareText, splitParts } from '@capi/shared/crypto-portfolio'
import { formatCents } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import { Coins, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type {
  AccountHoldingsDto,
  AssetCostDto,
  ValuedHoldingDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { AddPill } from '#/ui/AddPill'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { Words } from './AssetCard'
import { CoinLogo } from './CoinLogo'
import { splitPalette } from './palette'

type Asset = WalletAsset<ValuedHoldingDto>

const STATUS_COLORS = (theme: Theme) => ({
  muted: theme.muted,
  warn: theme.amber,
  good: theme.good,
  bad: theme.bad,
})

/** A few words under an amount, in their colour. */
function Note({ children, color }: { children: string; color: string }) {
  return (
    <T
      size={16.5}
      tabular
      color={color}
      numberOfLines={1}
      maxFontSizeMultiplier={TIGHT_TEXT}
    >
      {children}
    </T>
  )
}

/**
 * One line on two rows (#323): where it is held (or the coin's name) and
 * its value, then the quantity and the gain, or why there is no value.
 */
function HoldingRow({
  holding,
  color,
  mixed,
  settling,
  onEdit,
}: {
  holding: ValuedHoldingDto
  color?: string
  /** The list holds both lines typed by hand and lines read. */
  mixed: boolean
  settling: boolean
  /** A line typed by hand opens its editor. */
  onEdit?: () => void
}) {
  const theme = useTheme()
  const status = holdingStatus(holding, settling)
  return (
    <Row
      leading={<CoinLogo symbol={holding.symbol} color={color} />}
      title={holdingTitle(holding)}
      subtitle={holdingDetails(holding, mixed)}
      amount={holding.valueCents === null ? '—' : rowAmount(holding.valueCents)}
      note={
        status && (
          <Note color={STATUS_COLORS(theme)[status.tone]}>{status.text}</Note>
        )
      }
      onPress={onEdit}
    />
  )
}

/** Where a line is: its chain, or the coin's name for a line typed. */
const lineLocation = (line: ValuedHoldingDto) => line.location || line.name

/** « 1 BTC = 60 000 € · cours il y a 3 min », or null without a price. */
function priceWords(line: ValuedHoldingDto | null, now: Date): string | null {
  if (!line || line.priceEur === null || line.priceFetchedAt === null)
    return null
  return `1 ${line.symbol} = ${formatPrice(line.priceEur)} · ${
    line.priceSource === 'manual' ? 'cours manuel, ' : 'cours '
  }${formatPriceAge(line.priceFetchedAt, now)}`
}

/** One chain of an asset: where, how much, its value; « Supprimer » on a
 * line typed by hand. */
function ChainLine({
  line,
  mixed,
  onDelete,
}: {
  line: ValuedHoldingDto
  mixed: boolean
  onDelete?: () => void
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 24,
      }}
    >
      <T size={15} color={theme.muted} tabular style={{ flex: 1 }}>
        {[
          lineLocation(line),
          `${formatQuantity(line.quantity)} ${line.symbol}`,
          mixed &&
            (line.origin === 'manual'
              ? 'saisi à la main'
              : DERIVED_ORIGIN_LABELS[line.origin].toLowerCase()),
        ]
          .filter(Boolean)
          .join(' · ')}
      </T>
      <T size={15} color={theme.muted} tabular>
        {line.valueCents === null ? '—' : formatCents(line.valueCents)}
      </T>
      {onDelete && (
        <Press
          accessibilityLabel={`Supprimer ${line.symbol} · ${lineLocation(line)}`}
          onPress={onDelete}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <T size={15} weight={600} color={theme.destructive}>
            Supprimer
          </T>
        </Press>
      )}
    </View>
  )
}

/** Under an asset's row: its chains, its price, what its coins cost. */
function AssetDetails({
  asset,
  cost,
  mixed,
  settling,
  now,
  onDelete,
}: {
  asset: Asset
  cost?: AssetCostDto
  mixed: boolean
  settling: boolean
  now: Date
  /** Lines typed by hand before can only be deleted (#269). */
  onDelete?: (line: ValuedHoldingDto) => void
}) {
  const theme = useTheme()
  const price = priceWords(asset.priced, now)
  const stale = (asset.priced?.priceStale ?? false) && !settling
  return (
    <View
      style={{ gap: 4, paddingLeft: 71, paddingRight: 14, paddingBottom: 12 }}
    >
      {asset.lines.map((line) => (
        <ChainLine
          key={line.id}
          line={line}
          mixed={mixed}
          onDelete={
            onDelete && line.origin === 'manual'
              ? () => onDelete(line)
              : undefined
          }
        />
      ))}
      {price && (
        <Words color={stale ? theme.amber : undefined}>
          {stale ? `${price}, non à jour` : price}
        </Words>
      )}
      {cost && costLines(cost).map((line) => <Words key={line}>{line}</Words>)}
      {asset.valueCents === null && (
        <Words>
          Jeton sans cours : il ne compte pas dans la valeur du wallet.
        </Words>
      )}
    </View>
  )
}

/**
 * One asset of a wallet (#294): its name over its quantity and how many
 * chains hold it, its value over its share. A tap unfolds its chains, its
 * price and what its coins cost.
 */
function AssetRow({
  asset,
  color,
  totalCents,
  ...details
}: {
  asset: Asset
  color?: string
  totalCents: number
  cost?: AssetCostDto
  mixed: boolean
  settling: boolean
  now: Date
  onDelete?: (line: ValuedHoldingDto) => void
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const several = asset.lines.length > 1
  const place = lineLocation(asset.lines[0])
  const share =
    asset.valueCents !== null && totalCents > 0
      ? shareText(asset.valueCents, totalCents)
      : null
  return (
    <View>
      <Row
        leading={<CoinLogo symbol={asset.symbol} color={color} />}
        title={asset.name}
        subtitle={[
          `${formatQuantity(asset.quantity)} ${asset.symbol}`,
          several
            ? plural(asset.lines.length, 'réseau', 'réseaux')
            : place !== asset.name && place,
        ]
          .filter(Boolean)
          .join(' · ')}
        amount={
          asset.valueCents === null ? 'sans cours' : rowAmount(asset.valueCents)
        }
        note={share && <Note color={theme.muted}>{share}</Note>}
        open={open}
        onPress={() => {
          haptic.key()
          setOpen(!open)
        }}
      />
      {open && <AssetDetails asset={asset} {...details} />}
    </View>
  )
}

/** « 3 actifs · 2 réseaux · cours il y a 3 min », under the title. */
function listNote(
  data: AccountHoldingsDto,
  assets: readonly Asset[],
  now: Date,
): string | undefined {
  if (assets.length === 0) return undefined
  const chains = new Set(data.holdings.map((holding) => holding.location))
  const age = oldestPriceAge(data.holdings, now)
  return [
    plural(assets.length, 'actif'),
    chains.size > 1 && plural(chains.size, 'réseau', 'réseaux'),
    data.priceApiEnabled ? age && `cours ${age}` : 'cours saisis à la main',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** What an empty list says: nothing typed yet, or nothing read. */
function emptyTitle(data: AccountHoldingsDto, wallet: boolean): string {
  if (!wallet) return 'Pas encore d’avoir'
  if (!data.sync?.enabled) return 'Lecture désactivée'
  return data.sync.syncedAt ? 'Aucun solde trouvé' : 'Pas encore lu'
}

/**
 * « Prix de revient » per asset (#373), then the euros waiting on an
 * exchange, counted in its value.
 */
function Costs({ data }: { data: AccountHoldingsDto }) {
  const theme = useTheme()
  const fiat = data.totals.fiatCents
  if (data.costs.length === 0 && fiat === 0) return null
  return (
    <View style={{ gap: 6, paddingHorizontal: 5 }}>
      {data.costs.map((cost) => (
        <View
          key={cost.assetId}
          accessible
          style={{ flexDirection: 'row', gap: 10 }}
        >
          <T size={15} weight={600} style={{ width: 52 }} numberOfLines={1}>
            {cost.symbol}
          </T>
          <T size={15} color={theme.muted} tabular style={{ flex: 1 }}>
            {costLines(cost).join(' · ')}
          </T>
        </View>
      ))}
      {fiat > 0 && (
        <Words>
          {`${formatCents(fiat)} en euros sur la plateforme, comptés dans la valeur.`}
        </Words>
      )}
    </View>
  )
}

/**
 * What the account holds. A wallet: one row per asset, its chains and its
 * price folded under it, the tokens without a price last (#294). A platform
 * or lines typed by hand: one row per line, then what each asset cost.
 */
export function AccountHoldings({
  data,
  wallet,
  settling,
  now,
  onAdd,
  onLine,
}: {
  data: AccountHoldingsDto
  wallet: boolean
  /** The live step is due or running: a stale price is not news yet. */
  settling: boolean
  now: Date
  /** « Ajouter un avoir », where lines are typed by hand. */
  onAdd?: () => void
  /**
   * A line typed by hand was tapped: its editor, or on a wallet, whose
   * lines are read on the chain, its delete question (#269).
   */
  onLine?: (line: ValuedHoldingDto) => void
}) {
  const theme = useTheme()
  const assets = groupHoldings(data.holdings)
  const colors = new Map(
    splitParts(assets, splitPalette(theme)).map((part) => [
      part.key,
      part.color,
    ]),
  )
  const mixed = mixedOrigins(data.holdings)
  const priced = assets.filter((asset) => asset.valueCents !== null)
  const total = priced.reduce((sum, asset) => sum + (asset.valueCents ?? 0), 0)
  const costs = new Map(data.costs.map((cost) => [cost.assetId, cost]))
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle
        note={listNote(data, assets, now)}
        end={
          onAdd &&
          data.holdings.length > 0 && (
            <AddPill label="Ajouter un avoir" onPress={onAdd} />
          )
        }
      >
        Avoirs
      </SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {data.holdings.length === 0 ? (
          <EmptyState
            inline
            icon={Coins}
            color={theme.chart4}
            title={emptyTitle(data, wallet)}
          >
            {onAdd && (
              <Button icon={Plus} label="Ajouter un avoir" onPress={onAdd} />
            )}
          </EmptyState>
        ) : wallet ? (
          assets.map((asset) => (
            <AssetRow
              key={asset.assetId}
              asset={asset}
              color={colors.get(asset.assetId)}
              totalCents={total}
              cost={costs.get(asset.assetId)}
              mixed={mixed}
              settling={settling}
              now={now}
              onDelete={onLine}
            />
          ))
        ) : (
          data.holdings.map((holding) => (
            <HoldingRow
              key={holding.id}
              holding={holding}
              color={colors.get(holding.assetId)}
              mixed={mixed}
              settling={settling}
              onEdit={
                onLine && holding.origin === 'manual'
                  ? () => onLine(holding)
                  : undefined
              }
            />
          ))
        )}
      </Card>
      {!wallet && <Costs data={data} />}
    </View>
  )
}
