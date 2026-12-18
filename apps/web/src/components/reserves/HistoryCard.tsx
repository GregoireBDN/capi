import { Card } from '@capi/ui'
import { SectionTitle } from '#/components/shared'
import type { ReservesDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { monthInitial, monthName } from './format'

const HEIGHT = 96
const LETTERS = 22
const BAR = 18

/**
 * « Historique » (#996, block 2): the last 12 months, one bar each for
 * what was moved to savings (#1075, « mis de côté », what the plan counts),
 * green when the month reached the plan's amount (the dashed line), amber
 * when it did not, pale while the month is not complete; « 8 / 12 » the
 * months that made it, their average below.
 */
export function HistoryCard({ plan }: { plan: ReservesDto }) {
  const goal =
    plan.monthlyCents !== null && plan.monthlyCents > 0
      ? plan.monthlyCents
      : null
  const months = plan.history
  const top = Math.max(goal ?? 0, ...months.map((m) => m.movedCents), 1)
  const complete = months.filter((m) => m.complete)
  const reached =
    goal === null ? 0 : complete.filter((m) => m.movedCents >= goal).length
  const width = months.length * (BAR + 10)
  const y = (cents: number) => HEIGHT - (Math.max(cents, 0) / top) * HEIGHT

  return (
    // E (#1095): the title and « 10 / 11 » on the page, above the card.
    <section aria-labelledby="reserves-history" className="space-y-1.5">
      <SectionTitle
        id="reserves-history"
        title="Historique"
        end={
          goal !== null &&
          complete.length > 0 && (
            <span className="bg-chart-3/15 text-chart-delta-good rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums">
              {reached} / {complete.length}
            </span>
          )
        }
      />
      <Card className="gap-3 p-4">
        <svg
          role="img"
          aria-label={months
            .map(
              (m) => `${monthName(m.month)} ${formatWholeEuros(m.movedCents)}`,
            )
            .join(', ')}
          viewBox={`0 0 ${width} ${HEIGHT + LETTERS}`}
          className="mx-auto h-auto w-full max-w-[22rem]"
        >
          {months.map((m, i) => {
            const ok = goal !== null && m.movedCents >= goal
            const barTop = y(m.movedCents)
            return (
              <g key={m.month}>
                <rect
                  x={i * (BAR + 10) + 5}
                  y={Math.min(barTop, HEIGHT - 3)}
                  width={BAR}
                  height={Math.max(HEIGHT - barTop, 3)}
                  rx={5}
                  className={ok ? 'fill-chart-3' : 'fill-chart-over'}
                  opacity={m.complete ? (ok ? 1 : 0.75) : 0.35}
                />
                <text
                  x={i * (BAR + 10) + 5 + BAR / 2}
                  y={HEIGHT + LETTERS - 3}
                  textAnchor="middle"
                  className="fill-muted-foreground"
                  fontSize={15}
                >
                  {monthInitial(m.month)}
                </text>
              </g>
            )
          })}
          {goal !== null && (
            <line
              x1={0}
              x2={width}
              y1={y(goal)}
              y2={y(goal)}
              className="stroke-muted-foreground"
              strokeDasharray="4 4"
              strokeWidth={1}
            />
          )}
        </svg>
        {complete.length > 0 && (
          <p className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
            Moyenne{' '}
            {formatWholeEuros(
              Math.round(
                complete.reduce((sum, m) => sum + m.movedCents, 0) /
                  complete.length,
              ),
            )}
          </p>
        )}
      </Card>
    </section>
  )
}
