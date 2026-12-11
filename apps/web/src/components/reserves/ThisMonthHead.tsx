import type { ReservesDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { monthName } from './format'

/**
 * The head of the plan (#996, the owner's « P · Un seul bloc », block 1):
 * the month's name and « N mois de suite » that made it, what it put
 * aside « sur 600 € / mois » (a tap changes the amount), one primary bar
 * across the card, full once the goal is reached. No icons, no extra
 * figure (his ask). The tubes follow in the same card. A partial month says how far
 * its data goes.
 */
export function ThisMonthHead({
  plan,
  onMonthly,
}: {
  plan: ReservesDto
  onMonthly: () => void
}) {
  const { thisMonth, monthlyCents, streak } = plan
  const goal = monthlyCents !== null && monthlyCents > 0 ? monthlyCents : null
  const saved = thisMonth.savedCents
  const share = goal === null ? 0 : Math.max(saved, 0) / goal
  return (
    <section aria-label="Ce mois" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm whitespace-nowrap">
          {monthName(thisMonth.month)}
          {thisMonth.status === 'partial' && thisMonth.throughDay !== null
            ? ` · au ${thisMonth.throughDay}`
            : ''}
        </p>
        {streak > 0 && (
          <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
            {streak} mois de suite
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <p className="text-3xl font-bold whitespace-nowrap tabular-nums">
          {formatWholeEuros(saved)}
        </p>
        <button
          type="button"
          onClick={onMonthly}
          aria-label="Mis de côté chaque mois, changer"
          className="text-muted-foreground focus-visible:ring-ring touch-hitbox relative rounded-md text-base whitespace-nowrap tabular-nums outline-none focus-visible:ring-2"
        >
          {goal !== null ? (
            <>
              sur{' '}
              <span className="text-primary font-semibold underline decoration-dotted underline-offset-4">
                {formatWholeEuros(goal)} / mois
              </span>
            </>
          ) : (
            <span className="text-primary font-semibold">
              Combien par mois ?
            </span>
          )}
        </button>
      </div>
      {goal !== null && (
        <div
          role="img"
          aria-label={`${Math.round(share * 100)} % de l’objectif`}
          className="bg-primary/15 relative h-3.5 overflow-hidden rounded-full"
        >
          <span
            className="bg-primary absolute inset-y-0 left-0 rounded-full"
            style={{ width: `${Math.min(share, 1) * 100}%` }}
          />
        </div>
      )}
    </section>
  )
}
