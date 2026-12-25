import { cn, DateField, Meter } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useId } from 'react'
import { toast } from 'sonner'
import type { AccountDto } from '#/api/types.gen'
import { afterAccountsChanged, updateAccount } from '#/components/account-core'
import { BARE_DATE } from '#/components/sheets'
import {
  ceilingShare,
  fiveYearsOn,
  PEA_CEILING_CENTS,
  timeElapsed,
  timeLeftText,
} from '@capi/shared/positions'
import { formatCalendarDate, formatWholeEuros } from '@capi/shared/money'

/**
 * A PEA's own facts (ADR 0006 § 7), at the end of its summary (#413, A):
 * what was invested (its invested amount, #370) against the ceiling, and the
 * 5-year date from its opening day.
 */
export function PeaFacts({
  account,
  investedCents,
  today,
  writable,
}: {
  account: Pick<AccountDto, 'id' | 'openedOn'>
  /** The account's invested amount, or null when unknown. */
  investedCents: number | null
  today: string
  writable: boolean
}) {
  const opened = account.openedOn
  const mark = opened ? fiveYearsOn(opened) : null
  const elapsed = opened && mark ? timeElapsed(opened, mark, today) : 0
  const remaining = mark ? timeLeftText(today, mark) : null
  const share = investedCents === null ? 0 : ceilingShare(investedCents)
  return (
    <div className="space-y-3 pt-4">
      {investedCents !== null && (
        <div className="space-y-1.5">
          {/* « Plafond 150 000 € » and what is in it, on one line at 320px. */}
          <p className="flex items-baseline gap-x-3 text-sm">
            <span className="text-muted-foreground min-w-0 break-normal">
              Plafond {formatWholeEuros(PEA_CEILING_CENTS)}
            </span>
            <span className="ml-auto shrink-0 font-semibold whitespace-nowrap tabular-nums">
              {formatWholeEuros(investedCents)}
            </span>
          </p>
          <Meter
            value={share}
            max={1}
            size="md"
            label="Investi sur le plafond"
            valueText={`${Math.round(share * 100)} % du plafond`}
          />
          <p className="text-muted-foreground text-xs tabular-nums">
            {investedCents >= PEA_CEILING_CENTS
              ? 'Plafond atteint'
              : `Encore ${formatWholeEuros(PEA_CEILING_CENTS - investedCents)} possibles`}
          </p>
        </div>
      )}
      {/* Shaped like the ceiling (#413, the owner): the date, a bar of the
          time gone, what is left. */}
      {mark && (
        <div className="space-y-1.5">
          <p className="flex flex-wrap items-baseline gap-x-3 text-sm">
            <span className="text-muted-foreground">5 ans</span>
            <span className="ml-auto font-semibold whitespace-nowrap">
              {formatCalendarDate(mark)}
            </span>
          </p>
          <Meter
            value={elapsed}
            max={1}
            size="md"
            label="Temps écoulé avant les 5 ans"
          />
          <p className="text-muted-foreground text-xs tabular-nums">
            {remaining}
          </p>
        </div>
      )}
      {(writable || opened) && (
        <OpeningDay account={account} today={today} writable={writable} />
      )}
    </div>
  )
}

/**
 * « Ouvert le » (#1281): the row opens the calendar itself and the day
 * picked is saved at once; « Effacer » there takes the date off.
 */
function OpeningDay({
  account,
  today,
  writable,
}: {
  account: Pick<AccountDto, 'id' | 'openedOn'>
  today: string
  writable: boolean
}) {
  const queryClient = useQueryClient()
  const id = useId()
  const save = useMutation({
    mutationFn: (openedOn: string | null) =>
      updateAccount(account.id, { openedOn }),
    onSuccess: async (saved) => {
      toast.success(
        saved.openedOn
          ? `Ouvert le ${formatCalendarDate(saved.openedOn)}`
          : 'Date d’ouverture retirée',
      )
      await afterAccountsChanged(queryClient)
    },
    onError: () => toast.error('Impossible d’enregistrer la date.'),
  })
  return (
    <div className="flex min-h-11 items-center gap-3 text-sm">
      <label htmlFor={id} className="text-muted-foreground shrink-0">
        Ouvert le
      </label>
      <DateField
        id={id}
        title="Ouvert le"
        placeholder="Choisir la date"
        className={cn(BARE_DATE, 'ml-auto w-auto font-semibold')}
        max={today}
        clearable
        disabled={!writable || save.isPending}
        value={account.openedOn ?? ''}
        onChange={(day) => save.mutate(day === '' ? null : day)}
      />
    </div>
  )
}
