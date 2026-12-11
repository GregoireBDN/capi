import { Card, CardContent, RingFigure } from '@capi/ui'
import { FlameIcon } from 'lucide-react'
import type { ReservesDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { formatRate, monthName } from './format'

/**
 * « Ce mois » (#996, block 1): what the month put aside against the plan's
 * amount, as a ring, and the months in a row that made it 🔥. A partial
 * month says how far its data goes.
 */
export function ThisMonthCard({ plan }: { plan: ReservesDto }) {
  const { thisMonth, monthlyCents, streak } = plan
  const goal = monthlyCents !== null && monthlyCents > 0 ? monthlyCents : null
  const share = goal === null ? 0 : thisMonth.savedCents / goal
  return (
    <Card aria-label="Ce mois">
      <CardContent className="flex items-center gap-4">
        {goal !== null && (
          <RingFigure
            value={share}
            label={formatRate(Math.max(share, 0))}
            name="Part de l’objectif du mois"
            tone={share >= 1 ? 'good' : 'neutral'}
            className="size-[4.4rem]"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-muted-foreground text-sm whitespace-nowrap">
            {monthName(thisMonth.month)}
            {thisMonth.status === 'partial' && thisMonth.throughDay !== null
              ? ` · au ${thisMonth.throughDay}`
              : ''}
          </p>
          <p className="text-2xl font-bold whitespace-nowrap tabular-nums">
            {formatWholeEuros(thisMonth.savedCents)}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {goal !== null && (
              <span className="text-muted-foreground whitespace-nowrap tabular-nums">
                sur {formatWholeEuros(goal)}
              </span>
            )}
            {streak > 0 && (
              <span
                className="bg-chart-4/15 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold whitespace-nowrap tabular-nums"
                aria-label={`${streak} mois d’affilée`}
              >
                <FlameIcon aria-hidden className="text-chart-4 size-4" />
                {streak} mois
              </span>
            )}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
