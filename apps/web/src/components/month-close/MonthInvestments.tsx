import { Card, cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { MonthCloseDto } from '#/api/types.gen'
import { accountLinkSearch } from '#/components/account-core'
import { SectionTitle } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { ROW, TEXT } from './row'
import { formatWholeEuros } from '@capi/shared/money'
import { estimatedTotal } from '@capi/shared/month-answer'

const TITLE_ID = 'month-investments-title'

/** « ≈ 12 400 € », « estimé » for readers. */
function Estimate({ cents }: { cents: number }) {
  return (
    <span className="font-semibold whitespace-nowrap tabular-nums">
      <span aria-hidden className="text-muted-foreground font-normal">
        ≈{' '}
      </span>
      {formatWholeEuros(cents)}
      <span className="sr-only"> (estimé)</span>
    </span>
  )
}

/**
 * « Placements » (#1901): the month end of the investments no statement came
 * for (#939), each with its estimated value and opening its account, in one
 * white card like the spending over it. Nothing without any.
 */
export function MonthInvestments({ review }: { review: MonthCloseDto }) {
  const { estimated } = review.investments
  if (estimated.length === 0) return null
  const total = estimatedTotal(estimated)
  return (
    <section aria-labelledby={TITLE_ID} className="space-y-1.5">
      <SectionTitle
        id={TITLE_ID}
        title="Placements"
        tight
        end={
          total !== null && (
            <span className={cn('pr-3', TEXT)}>
              <Estimate cents={total} />
            </span>
          )
        }
      />
      <Card className="px-2 py-2">
        <ul>
          {estimated.map((account) => (
            <li key={account.id}>
              <Link
                to={ROUTES.account}
                params={{ accountId: account.id }}
                search={accountLinkSearch('month-review')}
                className={cn(ROW, TEXT)}
              >
                <span className="min-w-0 flex-1 leading-tight break-words hyphens-auto">
                  {account.name}
                </span>
                <Estimate cents={account.valueCents} />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}
