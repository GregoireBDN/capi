import { AreaChart, Button, Card, CardContent } from '@capi/ui'
import type { ChartConfig } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { ClockAlertIcon, PencilLineIcon } from 'lucide-react'
import type { AccountDto, SnapshotDto } from '#/api/types.gen'
import { AccountEnvelopesCardIfOn } from '#/components/envelopes'
import { formatCalendarDate, formatCents } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { AccountDetails } from '#/components/account-core'
import type { AccountDetail } from '#/components/account-core'
import { daysBetween } from '#/components/dates'

/**
 * Days after which a typed balance is due again (#775): once a month, as the
 * API's `BALANCE_ONLY_STALE_AFTER_DAYS`.
 */
export const BALANCE_ONLY_STALE_AFTER_DAYS = 31

const config = {
  value: { label: 'Solde', color: 'var(--chart-1)' },
} satisfies ChartConfig

/**
 * A « Solde seul » account (#775, the owner's « B · Par compte + Mes
 * soldes »): followed by the balances typed by hand, no import. One card:
 * the balance, its day and the change since the balance before, then the
 * typed balances as a curve once there are two; its envelopes; its typed
 * balances one tap away. Updating it is the page's main action.
 */
export function BalanceOnlyAccount({
  account,
  snapshots,
  writable,
  today,
  onUpdate,
  details,
}: {
  account: AccountDto
  /** Its typed balances, oldest first. */
  snapshots: SnapshotDto[]
  writable: boolean
  today: string
  onUpdate: () => void
  details?: (AccountDetail | null)[]
}) {
  const year = today.slice(0, 4)
  const latest = snapshots.at(-1)
  const previous = snapshots.at(-2)
  const stale =
    account.balanceDate === null ||
    daysBetween(account.balanceDate, today) > BALANCE_ONLY_STALE_AFTER_DAYS
  const change =
    latest && previous ? latest.valueCents - previous.valueCents : null

  return (
    <>
      <Card
        role="region"
        aria-label="Solde"
        className="min-w-0"
        data-testid="balance-only"
      >
        <CardContent className="@container space-y-3 pt-5">
          <p className="text-[clamp(1.5rem,12cqi,2.25rem)] leading-tight font-semibold whitespace-nowrap tabular-nums">
            {account.balanceCents === null
              ? '—'
              : formatCents(account.balanceCents)}
          </p>
          {account.balanceDate === null ? null : (
            <p
              className={cn(
                'flex flex-wrap items-center gap-x-2 text-sm',
                stale
                  ? 'text-warning-foreground dark:text-warning font-medium'
                  : 'text-muted-foreground',
              )}
            >
              {stale && <ClockAlertIcon aria-hidden className="size-4" />}
              <span>au {formatShortDay(account.balanceDate, year)}</span>
              {change !== null && previous && !stale && (
                <span
                  className={cn(
                    'tabular-nums',
                    change > 0 && 'text-chart-delta-good',
                    change < 0 && 'text-chart-delta-bad',
                  )}
                >
                  {change > 0 ? '+' : ''}
                  {formatCents(change)} depuis le{' '}
                  {formatShortDay(previous.date, year)}
                </span>
              )}
            </p>
          )}
          {snapshots.length >= 2 && (
            <AreaChart
              data={snapshots.map((snapshot) => ({
                date: snapshot.date,
                value: snapshot.valueCents,
              }))}
              index="date"
              config={config}
              indexScale="time"
              tooltipIndexFormatter={formatCalendarDate}
              indexLabel="Date"
              label="Solde du compte à chaque mise à jour"
              height={140}
            />
          )}
          {writable && account.balanceCents === null && (
            <Button
              className="w-full"
              iconStart={<PencilLineIcon />}
              onClick={onUpdate}
            >
              Indiquer le solde
            </Button>
          )}
        </CardContent>
      </Card>
      <AccountEnvelopesCardIfOn accountId={account.id} writable={writable} />
      <AccountDetails items={details ?? []} />
    </>
  )
}
