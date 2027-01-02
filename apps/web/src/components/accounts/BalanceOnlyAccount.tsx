import { AnswerFigure, AreaChart, Button, Card, CardContent } from '@capi/ui'
import type { ChartConfig } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { ClockAlertIcon, PencilLineIcon } from 'lucide-react'
import type { AccountDto, SnapshotDto } from '#/api/types.gen'
import {
  AccountEnvelopesCardIfOn,
  useSplitKeyDetail,
} from '#/components/envelopes'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { AccountDetails } from '#/components/account-core'
import type { AccountDetail } from '#/components/account-core'
import { changeSincePrevious } from '@capi/shared/account-page'
import { balanceDue } from '@capi/shared/accounts'
import { useSourceDetail } from '#/components/account-source'
import { SavingsInterest } from './SavingsInterest'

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
  const stale = balanceDue(account, today)
  const change = changeSincePrevious(snapshots)
  const source = useSourceDetail(account, writable)
  const splitKey = useSplitKeyDetail(account.id, writable)

  return (
    <>
      {/* The balance on the page, its curve in a card (E, #1093). */}
      <section
        aria-label="Solde"
        className="@container min-w-0 space-y-4"
        data-testid="balance-only"
      >
        <AnswerFigure
          label="Solde"
          value={
            account.balanceCents === null
              ? '—'
              : formatCents(account.balanceCents)
          }
        >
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
              {change !== null && !stale && (
                <span
                  className={cn(
                    'tabular-nums',
                    change.cents > 0 && 'text-chart-delta-good',
                    change.cents < 0 && 'text-chart-delta-bad',
                  )}
                >
                  {change.cents > 0 ? '+' : ''}
                  {formatCents(change.cents)} depuis le{' '}
                  {formatShortDay(change.since, year)}
                </span>
              )}
            </p>
          )}
        </AnswerFigure>
        {snapshots.length >= 2 && (
          <Card className="min-w-0 py-4">
            <CardContent className="px-4">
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
            </CardContent>
          </Card>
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
      </section>
      <SavingsInterest account={account} writable={writable} today={today} />
      <AccountEnvelopesCardIfOn accountId={account.id} writable={writable} />
      <AccountDetails
        items={[splitKey.detail, source.detail, ...(details ?? [])]}
      />
      {splitKey.panel}
      {source.panel}
    </>
  )
}
