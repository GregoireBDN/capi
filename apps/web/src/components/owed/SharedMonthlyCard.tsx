import { Card, CardContent, CardHeader, CardTitle, cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { ContactSharedItemDto } from '#/api/types.gen'
import { Monogram } from '#/components/subscriptions/RecurringAvatar'
import { ROUTES } from '#/lib/routes'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'

/**
 * The recurring charges shared with someone, on their page (the owner's mix
 * of « A · Lignes » and « B · Pastilles », 2026-12-11): one full-width pill
 * per charge with its monogram, its name and their part per month, green
 * when they pay it back, orange when the owner passes it on (a shared
 * income, #950); the two monthly totals in the title. A tap opens
 * Abonnements, where the share is changed.
 */
export function SharedMonthlyCard({
  items,
}: {
  items: ContactSharedItemDto[]
}) {
  const total = (direction: ContactSharedItemDto['direction']) =>
    items
      .filter((item) => item.direction === direction)
      .reduce((sum, item) => sum + item.monthlyCents, 0)
  const owedToMe = total('debit')
  const iOwe = total('credit')
  return (
    <Card size="sm" data-slot="shared-monthly">
      <CardHeader className="flex flex-row flex-wrap items-center gap-x-3">
        <CardTitle className="flex-1 whitespace-nowrap">Chaque mois</CardTitle>
        <span className="flex gap-3 whitespace-nowrap">
          {owedToMe > 0 && (
            <span
              className={cn('text-sm font-semibold tabular-nums', OWED_TONE)}
            >
              +{shortCents(owedToMe)}
            </span>
          )}
          {iOwe > 0 && (
            <span
              className={cn('text-sm font-semibold tabular-nums', OWE_TONE)}
            >
              −{shortCents(iOwe)}
            </span>
          )}
        </span>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {items.map((item) => {
            const inbound = item.direction === 'debit'
            return (
              <li key={item.recurringItemId}>
                <Link
                  to={ROUTES.subscriptions}
                  className="glass-bar flex min-h-11 items-center gap-3 rounded-full py-1.5 pr-4 pl-2"
                >
                  <Monogram item={item} />
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  <span
                    className={cn(
                      'shrink-0 font-semibold whitespace-nowrap tabular-nums',
                      inbound ? OWED_TONE : OWE_TONE,
                    )}
                  >
                    <span className="sr-only">
                      {inbound ? 'Vous doit ' : 'Vous lui devez '}
                    </span>
                    {shortCents(item.monthlyCents)}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </CardContent>
    </Card>
  )
}
