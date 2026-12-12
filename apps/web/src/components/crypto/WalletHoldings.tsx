import {
  Badge,
  Button,
  Card,
  CardContent,
  cn,
  ConfirmDialog,
  EmptyState,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CoinsIcon, Trash2Icon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import type {
  AssetCostDto,
  AccountHoldingsDto,
  ValuedHoldingDto,
} from '#/api/types.gen'
import { DashboardCardHeader } from '#/components/shared'
import { formatCents } from '#/lib/money'
import { plural } from '#/lib/plural'
import { AssetBadge } from './AssetBadge'
import { holdingErrorMessage } from './errors'
import { formatPrice, formatPriceAge, formatQuantity } from './format'
import { afterHoldingsChanged, removeHolding } from './queries'
import { DERIVED_ORIGIN_LABELS } from './sources'
import { shareText, splitParts } from './wallet-assets'
import { costLines } from './pending-text'
import type { SplitPart, WalletAsset } from './wallet-assets'

export function SplitBar({
  parts,
  totalCents,
}: {
  parts: readonly SplitPart[]
  totalCents: number
}) {
  const summary = parts
    .map((part) => `${part.label} ${shareText(part.valueCents, totalCents)}`)
    .join(', ')
  return (
    <div className="space-y-2">
      <div
        role="img"
        aria-label={`Répartition : ${summary}`}
        className="bg-muted flex h-3 overflow-hidden rounded-full"
      >
        {parts.map((part) => (
          <span
            key={part.key}
            className="border-card h-full border-r-2 last:border-r-0"
            style={{
              width: `${(part.valueCents / totalCents) * 100}%`,
              background: part.color,
            }}
          />
        ))}
      </div>
      <ul aria-hidden className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {parts.map((part) => (
          <li key={part.key} className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: part.color }}
            />
            {part.label}
            <span className="text-muted-foreground tabular-nums">
              {shareText(part.valueCents, totalCents)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------------------------------------------------------------------------
 * Holdings
 * ------------------------------------------------------------------------- */

/** Where a line is: its chain, or « Saisi à la main » for a manual line. */
function lineLocation(line: ValuedHoldingDto): string {
  return line.location || line.name
}

function priceText(line: ValuedHoldingDto, now: Date): string | null {
  if (line.priceEur === null || line.priceFetchedAt === null) return null
  return `1 ${line.symbol} = ${formatPrice(line.priceEur)} · ${
    line.priceSource === 'manual' ? 'cours manuel, ' : 'cours '
  }${formatPriceAge(line.priceFetchedAt, now)}`
}

function AssetRow({
  asset,
  color,
  cost,
  totalCents,
  mixed,
  settling,
  now,
  onDelete,
}: {
  asset: WalletAsset
  color?: string
  /** What its coins cost (#373, « Prix de revient »). */
  cost?: AssetCostDto
  totalCents: number
  /** The wallet holds lines typed by hand beside the synced ones. */
  mixed: boolean
  /** The live step is due or running: a stale price is not news yet. */
  settling: boolean
  now: Date
  /** Lines typed by hand can only be deleted (#269). */
  onDelete?: (line: ValuedHoldingDto) => void
}) {
  const [open, setOpen] = useState(false)
  const detailsId = useId()
  const several = asset.lines.length > 1
  const price = asset.priced ? priceText(asset.priced, now) : null
  const subtitle = [
    `${formatQuantity(asset.quantity)} ${asset.symbol}`,
    several
      ? plural(asset.lines.length, 'réseau', 'réseaux')
      : lineLocation(asset.lines[0]) !== asset.name
        ? lineLocation(asset.lines[0])
        : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const share =
    asset.valueCents !== null && totalCents > 0
      ? shareText(asset.valueCents, totalCents)
      : null
  const label = [
    asset.name,
    asset.valueCents === null ? 'sans cours' : formatCents(asset.valueCents),
    subtitle,
    share,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <li>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={() => setOpen(!open)}
        className={cn(
          'hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm outline-none focus-visible:ring-2',
          open && 'bg-muted/40',
        )}
      >
        <AssetBadge symbol={asset.symbol} color={color} />
        {/* Name and value on one line, quantity and share on the next. */}
        <span className="block min-w-0 flex-1 space-y-0.5">
          <span className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate font-medium">
              {asset.name}
            </span>
            {asset.valueCents === null ? (
              <span className="text-muted-foreground shrink-0 text-xs">
                sans cours
              </span>
            ) : (
              <span className="shrink-0 font-medium whitespace-nowrap tabular-nums">
                {formatCents(asset.valueCents)}
              </span>
            )}
          </span>
          <span className="text-muted-foreground flex items-baseline gap-3 text-xs tabular-nums">
            <span className="min-w-0 flex-1">{subtitle}</span>
            {share && (
              <span className="shrink-0 whitespace-nowrap">{share}</span>
            )}
          </span>
        </span>
      </button>
      <div
        id={detailsId}
        hidden={!open}
        className="text-muted-foreground mb-2 space-y-1 px-2 text-xs @[12rem]:pl-[52px]"
      >
        <ul aria-label={`Lignes ${asset.symbol}`} className="space-y-1">
          {asset.lines.map((line) => (
            <li key={line.id} className="flex min-h-6 items-center gap-3">
              <span className="min-w-0 flex-1 tabular-nums">
                <span className="whitespace-nowrap">{lineLocation(line)}</span>
                {' · '}
                <span className="whitespace-nowrap">
                  {formatQuantity(line.quantity)} {line.symbol}
                </span>
                {mixed && (
                  <Badge variant="secondary" outline className="ml-1.5">
                    {line.origin === 'manual'
                      ? 'Saisi à la main'
                      : DERIVED_ORIGIN_LABELS[line.origin]}
                  </Badge>
                )}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap tabular-nums">
                {line.valueCents === null ? '—' : formatCents(line.valueCents)}
                {onDelete && line.origin === 'manual' && (
                  <Button
                    size="sm"
                    iconOnly
                    variant="secondary"
                    ghost
                    aria-label={`Supprimer ${line.symbol} · ${lineLocation(line)}`}
                    onClick={() => onDelete(line)}
                  >
                    <Trash2Icon />
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
        {price && (
          <p className="flex flex-wrap items-center gap-1.5 tabular-nums">
            {price}
            {asset.priced?.priceStale && !settling && (
              <Badge variant="warning" outline>
                Non à jour
              </Badge>
            )}
          </p>
        )}
        {cost &&
          costLines(cost).map((line) => (
            <p key={line} className="tabular-nums">
              {line}
            </p>
          ))}
        {asset.valueCents === null && (
          <p>Jeton sans cours : il ne compte pas dans la valeur du wallet.</p>
        )}
      </div>
    </li>
  )
}

/** « cours il y a 3 min »: the oldest price shown, said once for the list. */
function pricesText(data: AccountHoldingsDto, now: Date): string | null {
  if (!data.priceApiEnabled) return 'cours saisis à la main'
  const fetched = data.holdings
    .map((holding) => holding.priceFetchedAt)
    .filter((at): at is string => at !== null)
    .sort()
  return fetched.length > 0 ? `cours ${formatPriceAge(fetched[0], now)}` : null
}

/**
 * The holdings by asset (#294): one row per asset, its chains and price
 * folded under it, the tokens without a price last. Lines typed by hand
 * before (#269) can only be deleted.
 */
export function WalletHoldings({
  accountId,
  data,
  assets,
  writable,
  settling,
  now,
}: {
  accountId: string
  data: AccountHoldingsDto
  assets: readonly WalletAsset[]
  writable: boolean
  settling: boolean
  now: Date
}) {
  const queryClient = useQueryClient()
  const [deleting, setDeleting] = useState<ValuedHoldingDto>()
  const remove = useMutation({
    mutationFn: (holding: ValuedHoldingDto) =>
      removeHolding(accountId, holding.id),
    onSuccess: async (_, holding) => {
      toast.success(`${holding.symbol} supprimé`)
      setDeleting(undefined)
      await afterHoldingsChanged(queryClient)
    },
    onError: (error) => toast.error(holdingErrorMessage(error)),
  })

  const priced = assets.filter((asset) => asset.valueCents !== null)
  const unpriced = assets.filter((asset) => asset.valueCents === null)
  const total = priced.reduce((sum, asset) => sum + (asset.valueCents ?? 0), 0)
  const parts = splitParts(assets)
  const partsTotal = parts.reduce((sum, part) => sum + part.valueCents, 0)
  const colors = new Map(parts.map((part) => [part.key, part.color]))
  const mixed =
    data.holdings.some((holding) => holding.origin !== 'manual') &&
    data.holdings.some((holding) => holding.origin === 'manual')
  const chains = new Set(data.holdings.map((holding) => holding.location))
  const status = [
    assets.length > 0 && plural(assets.length, 'actif'),
    chains.size > 1 && plural(chains.size, 'réseau', 'réseaux'),
    assets.length > 0 && pricesText(data, now),
  ]
    .filter(Boolean)
    .join(' · ')
  const costs = new Map(data.costs.map((cost) => [cost.assetId, cost]))
  const rowProps = {
    totalCents: total,
    mixed,
    settling,
    now,
    onDelete: writable ? setDeleting : undefined,
  }

  return (
    <Card role="region" aria-label="Avoirs crypto" className="min-w-0">
      <DashboardCardHeader title="Avoirs" status={status || undefined} />
      <CardContent className="@container space-y-4">
        {data.holdings.length === 0 ? (
          <EmptyState
            variant="inline"
            icon={<CoinsIcon />}
            tone="var(--chart-4)"
            title={
              !data.sync?.enabled
                ? 'Lecture désactivée'
                : data.sync.syncedAt
                  ? 'Aucun solde trouvé'
                  : 'Pas encore lu'
            }
          />
        ) : (
          <>
            {parts.length > 1 && partsTotal > 0 && (
              <SplitBar parts={parts} totalCents={partsTotal} />
            )}
            {priced.length > 0 && (
              <ul aria-label="Avoirs" className="space-y-0.5">
                {priced.map((asset) => (
                  <AssetRow
                    key={asset.assetId}
                    asset={asset}
                    color={colors.get(asset.assetId)}
                    cost={costs.get(asset.assetId)}
                    {...rowProps}
                  />
                ))}
              </ul>
            )}
            {unpriced.length > 0 && (
              <div className="space-y-1">
                <h3 className="text-muted-foreground px-2 text-sm font-medium">
                  Sans cours
                </h3>
                <ul aria-label="Avoirs sans cours" className="space-y-0.5">
                  {unpriced.map((asset) => (
                    <AssetRow
                      key={asset.assetId}
                      asset={asset}
                      cost={costs.get(asset.assetId)}
                      {...rowProps}
                    />
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
      <ConfirmDialog
        open={deleting !== undefined}
        onOpenChange={(open) => !open && setDeleting(undefined)}
        title={`Supprimer ${deleting?.symbol ?? 'cet avoir'} ?`}
        description="Cette ligne a été saisie à la main : les avoirs d’un wallet sont lus sur la blockchain. Elle ne pourra pas être saisie à nouveau."
        confirmLabel="Supprimer"
        variant="danger"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </Card>
  )
}

/* ---------------------------------------------------------------------------
 * Evolution
 * ------------------------------------------------------------------------- */
