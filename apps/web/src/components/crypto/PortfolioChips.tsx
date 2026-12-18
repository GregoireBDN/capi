import { cn, Popover, PopoverContent, PopoverTrigger } from '@capi/ui'
import {
  CheckIcon,
  CircleDashedIcon,
  LoaderCircleIcon,
  PencilLineIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { CryptoPortfolioDto } from '#/api/types.gen'
import { formatPriceAge } from './format'
import { staleShown } from './live-refresh'
import { withoutCostText } from './pending-text'

const CHIP =
  'relative inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0'

/**
 * One fact about the portfolio as a small pill: an icon and two or three
 * words, the whole sentence a tap away (the owner, 2026-12-18: « beaucoup
 * trop de texte »). Screen readers get the sentence.
 */
export function StatusChip({
  icon,
  short,
  sentence,
  warning = false,
}: {
  icon: ReactNode
  short: string
  /** The whole sentence; without one, the pill says it all. */
  sentence?: string
  warning?: boolean
}) {
  const tone = warning
    ? 'bg-warning/15 text-warning-foreground dark:text-warning'
    : 'bg-muted text-muted-foreground'
  if (!sentence) {
    return (
      <span className={cn(CHIP, tone)}>
        <span aria-hidden className="contents">
          {icon}
        </span>
        {short}
      </span>
    )
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            CHIP,
            tone,
            'focus-visible:ring-ring/50 touch-hitbox outline-none focus-visible:ring-[3px]',
          )}
        >
          <span aria-hidden className="contents">
            {icon}
          </span>
          <span aria-hidden>{short}</span>
          <span className="sr-only">{sentence}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto max-w-64 text-sm">
        {sentence}
      </PopoverContent>
    </Popover>
  )
}

/** While « Actualiser » or the live step runs: what it reads. */
function busyText(
  data: CryptoPortfolioDto,
  refreshing: boolean,
  live: boolean,
) {
  const syncing = data.accounts.some((account) => account.sync?.syncing)
  if (
    refreshing &&
    data.walletSyncEnabled &&
    data.accounts.some((account) => account.source === 'wallet')
  )
    return 'Lecture des wallets et des cours…'
  return syncing && !live && !refreshing
    ? 'Lecture des wallets…'
    : 'Actualisation des cours…'
}

/** How fresh the prices are: running, typed by hand, or their age. */
function FreshChip({
  data,
  busy,
  refreshing,
  live,
  now,
}: {
  data: CryptoPortfolioDto
  busy: boolean
  refreshing: boolean
  live: boolean
  now: Date
}) {
  if (busy) {
    return (
      <StatusChip
        icon={<LoaderCircleIcon className="animate-spin" />}
        short={busyText(data, refreshing, live)}
      />
    )
  }
  if (!data.priceApiEnabled) {
    return (
      <StatusChip
        icon={<PencilLineIcon />}
        short="Cours manuels"
        sentence="Cours saisis à la main"
      />
    )
  }
  return data.pricesAt ? (
    <StatusChip
      icon={<CheckIcon />}
      short={`Cours ${formatPriceAge(data.pricesAt, now)}`}
    />
  ) : null
}

/**
 * How fresh the portfolio is and what went wrong, as pills in one row
 * (#1095): the prices' age, a wallet not read, prices not refreshed, assets
 * without a price, coins whose cost is unknown.
 */
export function PortfolioChips({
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
  const busy = refreshing || live || syncing
  const missing = data.totals.missingPriceCount
  const without = withoutCostText(data.totals.unknown)
  return (
    <div className="flex flex-wrap gap-x-1.5 gap-y-3">
      <FreshChip
        data={data}
        busy={busy}
        refreshing={refreshing}
        live={live}
        now={now}
      />
      {failedWallets.map((account) => (
        <StatusChip
          key={account.accountId}
          icon={<TriangleAlertIcon />}
          short={`${account.name} non lu`}
          sentence={`${account.name} non lu : soldes de la lecture précédente.`}
          warning
        />
      ))}
      {staleShown(data, busy) && (
        <StatusChip
          icon={<TriangleAlertIcon />}
          short="Cours anciens"
          sentence="Cours non actualisés : les derniers connus sont utilisés."
          warning
        />
      )}
      {missing > 0 && (
        <StatusChip
          icon={<TriangleAlertIcon />}
          short={missing === 1 ? '1 sans cours' : `${missing} sans cours`}
          sentence={
            missing === 1
              ? 'Un actif sans cours connu : il ne compte pas dans le total.'
              : `${missing} actifs sans cours connu : ils ne comptent pas dans le total.`
          }
          warning
        />
      )}
      {without && (
        <StatusChip
          icon={<CircleDashedIcon />}
          short="Coût inconnu"
          sentence={`${without[0].toUpperCase() + without.slice(1)} : à préciser sur la page du compte.`}
        />
      )}
    </div>
  )
}
