import { SplitBar } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { formatWholeEuros } from '@capi/shared/money'
import { yearAhead, yearLines } from '@capi/shared/year-ahead'
import type { RecurringItemDto } from '#/api/types.gen'
import { SectionTitle, SeePill } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { SECTION_COLORS } from './SectionChoice'

/** The shortest bar of a charged month, in percent, so it still shows. */
const MIN_BAR_PERCENT = 4

/**
 * « L'année qui vient » (#1250) on Abonnements, one line a charged month
 * (#1878, the owner: the twelve small bars were squashed): the month, who
 * takes it, how much, and its bar across the card, in its sections'
 * colours. A line opens the year's
 * page on its month, the title's pill the page itself. Hidden while no
 * quarterly or yearly charge is followed.
 */
export function YearAheadCard({
  items,
  today,
}: {
  items: readonly RecurringItemDto[]
  today: string
}) {
  const year = yearAhead(items, today)
  if (year.totalCents === 0) return null
  return (
    <section aria-labelledby="year-ahead-title">
      <SectionTitle
        id="year-ahead-title"
        title="L’année qui vient"
        wrap
        end={
          <SeePill
            label={formatWholeEuros(year.totalCents)}
            to={ROUTES.yearAhead}
          />
        }
      />
      <ul className="card-surface rounded-card p-1">
        {yearLines(year).map(
          ({ month, name, who, totalCents, share, parts }) => (
            <li key={month}>
              <Link
                to={ROUTES.yearAhead}
                search={{ month }}
                className="hover:bg-muted/50 focus-visible:ring-ring/50 rounded-control block space-y-1.5 px-2.5 py-2.5 no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
              >
                <span className="flex items-baseline gap-2">
                  <span className="shrink-0 text-sm font-medium">{name}</span>
                  <span className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
                    {who}
                  </span>
                  <span className="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums">
                    {formatWholeEuros(totalCents)}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="bg-primary/10 block h-3 overflow-hidden rounded-full"
                >
                  <span
                    data-slot="year-bar"
                    className="block"
                    style={{
                      width: `${Math.max(MIN_BAR_PERCENT, share * 100)}%`,
                    }}
                  >
                    <SplitBar
                      size="lg"
                      gap={false}
                      parts={parts.map(({ key, value }) => ({
                        key,
                        value,
                        color: SECTION_COLORS[key],
                      }))}
                    />
                  </span>
                </span>
              </Link>
            </li>
          ),
        )}
      </ul>
    </section>
  )
}
