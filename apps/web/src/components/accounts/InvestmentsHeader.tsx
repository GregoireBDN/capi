import {
  AnswerFigure,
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
import { formatCents } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'

function signedCents(cents: number): string {
  return `${cents > 0 ? '+' : ''}${formatCents(cents)}`
}

/**
 * The Investissements card's header (#944, the owner's « C · Anneau »; the
 * big figure since #1089): the total, the result's rate as a ring beside
 * it, the result in one coloured line under it. The accounts left out of the result are a dashed disc and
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
  const tone =
    gain === null || gain === 0 ? 'neutral' : gain > 0 ? 'good' : 'bad'
  const Trend = gain !== null && gain < 0 ? TrendingDownIcon : TrendingUpIcon
  return (
    <>
      <AnswerFigure
        size="card"
        value={formatCents(totalCents)}
        aside={
          rate !== null && (
            <RingFigure
              value={Math.abs(rate)}
              label={formatSignedPercent(rate)}
              name="Résultat"
              tone={tone}
            />
          )
        }
      >
        {gain !== null && (
          <p
            className={cn(
              '-mt-2 inline-flex items-center gap-1 text-sm font-semibold whitespace-nowrap tabular-nums',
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
      </AnswerFigure>
    </>
  )
}

/**
 * At the end of the Investissements title (E, #1093): the accounts left out
 * of the result, and « ✳ Demander » to update the investments (#1059).
 */
export function InvestmentsTools({
  totals,
}: {
  totals: InvestmentsTotalsDto | undefined
}) {
  const left = totals?.withoutContributionsCount ?? 0
  return (
    <div className="flex items-center gap-2">
      {totals?.gainCents != null && left > 0 && <LeftOut count={left} />}
      <AskButton phrase="investments" compact />
    </div>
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
