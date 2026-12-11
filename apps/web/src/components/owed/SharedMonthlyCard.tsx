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
 * income, #950). The net per month in the title; when it goes both ways,
 * the two sides apart under it, each with its own sum (the owner's ask,
 * 2026-12-11). A tap opens Abonnements, where the share is changed.
 */
export function SharedMonthlyCard({
  name,
  items,
}: {
  name: string
  items: ContactSharedItemDto[]
}) {
  const owed = items.filter((item) => item.direction === 'debit')
  const owe = items.filter((item) => item.direction === 'credit')
  const total = (list: ContactSharedItemDto[]) =>
    list.reduce((sum, item) => sum + item.monthlyCents, 0)
  const net = total(owed) - total(owe)
  const both = owed.length > 0 && owe.length > 0
  return (
    <Card size="sm" data-slot="shared-monthly">
      <CardHeader className="flex flex-row items-center gap-x-3">
        <CardTitle className="flex-1 whitespace-nowrap">Chaque mois</CardTitle>
        <span
          className={cn(
            'font-semibold whitespace-nowrap tabular-nums',
            net > 0 ? OWED_TONE : net < 0 ? OWE_TONE : 'text-muted-foreground',
          )}
        >
          {net < 0 ? '−' : '+'}
          {shortCents(Math.abs(net))}
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        {both ? (
          <>
            <Side
              title={`${name} vous doit`}
              items={owed}
              cents={total(owed)}
            />
            <Side title="Vous lui devez" items={owe} cents={-total(owe)} />
          </>
        ) : (
          <Pills items={items} />
        )}
      </CardContent>
    </Card>
  )
}

/** One side of the month, its sum on the right of its title. */
function Side({
  title,
  items,
  cents,
}: {
  title: string
  items: ContactSharedItemDto[]
  cents: number
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-muted-foreground flex gap-3 px-1 text-sm font-medium">
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <span
          className={cn(
            'font-semibold whitespace-nowrap tabular-nums',
            cents < 0 ? OWE_TONE : OWED_TONE,
          )}
        >
          {cents < 0 ? '−' : '+'}
          {shortCents(Math.abs(cents))}
        </span>
      </h3>
      <Pills items={items} />
    </section>
  )
}

function Pills({ items }: { items: ContactSharedItemDto[] }) {
  return (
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
  )
}
