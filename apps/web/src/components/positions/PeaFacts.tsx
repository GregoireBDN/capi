import { cn, DateField, SettingDisc } from '@capi/ui'
import {
  CalendarIcon,
  ChevronRightIcon,
  GaugeIcon,
  HourglassIcon,
} from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useId } from 'react'
import { toast } from '#/lib/toast'
import type { AccountDto } from '#/api/types.gen'
import {
  afterAccountsChanged,
  FactRow,
  updateAccount,
} from '#/components/account-core'
import { BARE_DATE } from '#/components/sheets'
import { fiveYearsOn, PEA_CEILING_CENTS } from '@capi/shared/positions'
import { formatCalendarDate, formatWholeEuros } from '@capi/shared/money'

/**
 * A PEA's own facts (ADR 0006 § 7) as rows of its summary card (#1340):
 * what the ceiling still takes (from its invested amount, #370), the 5-year
 * date, and its opening day.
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
  return (
    <>
      {investedCents !== null && (
        <FactRow icon={GaugeIcon} color="var(--chart-1)" label="Plafond">
          {investedCents >= PEA_CEILING_CENTS
            ? 'atteint'
            : `reste ${formatWholeEuros(PEA_CEILING_CENTS - investedCents)}`}
        </FactRow>
      )}
      {mark && (
        <FactRow icon={HourglassIcon} color="var(--chart-6)" label="5 ans">
          {formatCalendarDate(mark)}
        </FactRow>
      )}
      {(writable || opened) && (
        <OpeningDay account={account} today={today} writable={writable} />
      )}
    </>
  )
}

/**
 * « Ouvert le » (#1281): the row opens the calendar itself and the day
 * picked is saved at once; « Effacer » there takes the date off. The day in
 * words, muted, before a « › » while it can change, as in the app (#1548).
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
    onError: () => toast.error('Date pas enregistrée, réessayez'),
  })
  return (
    <div className="relative flex min-h-[56px] items-center gap-3 px-3 text-[16px]">
      <SettingDisc icon={CalendarIcon} color="var(--chart-3)" />
      <label htmlFor={id} className="shrink-0">
        Ouvert le
      </label>
      <DateField
        id={id}
        title="Ouvert le"
        placeholder="À indiquer"
        formatValue={formatCalendarDate}
        className={cn(
          BARE_DATE,
          'text-muted-foreground ml-auto w-auto',
          writable && 'pr-7',
        )}
        max={today}
        clearable
        disabled={!writable || save.isPending}
        value={account.openedOn ?? ''}
        onChange={(day) => save.mutate(day === '' ? null : day)}
      />
      {writable && (
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute right-3 size-[18px]"
        />
      )}
    </div>
  )
}
