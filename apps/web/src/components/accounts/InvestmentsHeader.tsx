import {
  CardTitle,
  cn,
  formatSignedPercent,
  Popover,
  PopoverContent,
  PopoverTrigger,
  RingFigure,
} from '@capi/ui'
import {
  CircleDashedIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from 'lucide-react'
import type { InvestmentsTotalsDto } from '#/api/types.gen'
import { AskButton } from '#/components/access'
import { formatCents } from '#/lib/money'
import { plural } from '#/lib/plural'

function signedCents(cents: number): string {
  return `${cents > 0 ? '+' : ''}${formatCents(cents)}`
}

/**
 * The Investissements card's header (#944, the owner's « C · Anneau »):
 * the result's rate as a ring beside the total, the result in one coloured
 * line under it. The accounts left out of the result are a dashed disc and
 * their count, the words a tap away; the amount paid in is on each account.
 */
export function InvestmentsHeader({
  totalCents,
  totals,
}: {
  totalCents: number
  totals: InvestmentsTotalsDto | undefined
}) {
  const gain = totals?.gainCents ?? null
  const rate = totals?.returnRate ?? null
  const left = totals?.withoutContributionsCount ?? 0
  const tone =
    gain === null || gain === 0 ? 'neutral' : gain > 0 ? 'good' : 'bad'
  const Trend = gain !== null && gain < 0 ? TrendingDownIcon : TrendingUpIcon
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <CardTitle>Investissements</CardTitle>
        <div className="flex items-center gap-2">
          {gain !== null && left > 0 && <LeftOut count={left} />}
          {/* « ✳ Demander » to update the investments (#1059). */}
          <AskButton phrase="investments" compact />
        </div>
      </div>
      <div className="@container">
        <div className="flex items-center gap-4">
          {rate !== null && (
            <RingFigure
              value={Math.abs(rate)}
              label={formatSignedPercent(rate)}
              name="Résultat"
              tone={tone}
            />
          )}
          <div className="@container/total min-w-0 flex-1 space-y-1">
            <p className="text-[min(1.5rem,17cqi)] leading-none font-semibold whitespace-nowrap tabular-nums">
              {formatCents(totalCents)}
            </p>
            {gain !== null && (
              <p
                className={cn(
                  'inline-flex items-center gap-1 text-sm font-semibold whitespace-nowrap tabular-nums',
                  tone === 'good' && 'text-chart-delta-good',
                  tone === 'bad' && 'text-chart-delta-bad',
                  tone === 'neutral' && 'text-muted-foreground',
                )}
              >
                <Trend aria-hidden className="size-[1.1em]" />
                <span className="sr-only">Résultat </span>
                {signedCents(gain)}
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

/** « ◌ 3 »: the accounts without an amount paid in, out of the result. */
function LeftOut({ count }: { count: number }) {
  const words = `Hors résultat : ${plural(count, 'compte')} sans montant investi`
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={words}
          className="bg-muted text-muted-foreground touch-hitbox relative inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums"
        >
          <CircleDashedIcon aria-hidden className="size-[1.1em]" />
          {count}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto max-w-64 text-sm">
        {words}
      </PopoverContent>
    </Popover>
  )
}
