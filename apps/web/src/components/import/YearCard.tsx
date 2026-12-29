import { currentDay } from '@capi/shared/calendar'
import { YEAR_BAR_STAYS_MS, yearBars } from '@capi/shared/statement-year'
import type { YearBar } from '@capi/shared/statement-year'
import { formatShortDay } from '@capi/shared/statements'
import { cn, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { AccountDto, ImportDetailDto } from '#/api'
import {
  bankConnectionsQuery,
  BankSection,
} from '#/components/bank-connections'
import { statementYearQuery } from './api'
import { PALE_CARD } from './pale-blue'
import { YearBars } from './YearBars'

/** « 20 déc. » as large as can be; with its year it takes more room. */
const figureSize = (length: number) =>
  length <= 8
    ? 'text-[62px] max-[350px]:text-[54px]'
    : 'text-[42px] max-[350px]:text-[36px]'

/**
 * The day of the last operation over the year's bars, beside them on a
 * computer. While a month is touched, its operations take the day's place.
 */
function DayAndYear({ day, bars }: { day: string; bars: readonly YearBar[] }) {
  const [chosen, setChosen] = useState<number | null>(null)
  const leaving = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(leaving.current), [])
  const choose = (index: number) => {
    window.clearTimeout(leaving.current)
    setChosen(index)
  }
  const letGo = () => {
    window.clearTimeout(leaving.current)
    leaving.current = window.setTimeout(setChosen, YEAR_BAR_STAYS_MS, null)
  }
  const month = chosen === null ? undefined : bars.at(chosen)
  return (
    <div className="md:flex md:items-end md:justify-between md:gap-12">
      <div
        className={cn(
          'whitespace-nowrap',
          bars.length > 0 && 'md:min-w-[13rem] md:pb-[18px]',
        )}
      >
        <p className={cn('font-figure leading-none', figureSize(day.length))}>
          {month ? month.operations : day}
        </p>
        <p className="text-muted-foreground text-sm">
          {month ? month.words : 'Dernière opération'}
        </p>
      </div>
      {bars.length > 0 && (
        <YearBars
          bars={bars}
          chosen={chosen}
          onChoose={choose}
          onLetGo={letGo}
        />
      )}
    </div>
  )
}

/**
 * The top of Relevés (the owner's « L'année dans la carte », #1650): the
 * bank and its « Mettre à jour », the day of the last operation, then the
 * year, beside the day on a computer. Nothing yet, and no bank to connect: no card.
 */
export function YearCard({
  accounts,
  bankId,
  onReads,
}: {
  accounts: readonly AccountDto[]
  /** The bank just connected, whose panel opens. */
  bankId?: string
  /** What the bank had, one import to confirm per account. */
  onReads: (reads: ImportDetailDto[]) => void
}) {
  const banks = useQuery(bankConnectionsQuery)
  const year = useQuery(statementYearQuery)
  if (banks.isPending || year.isPending) {
    return <Skeleton className="h-72 w-full" aria-label="Chargement" />
  }
  // Without an answer about the banks, the rest of the page is there.
  const connects =
    banks.data?.available || Boolean(banks.data?.connections.length)
  const last = year.data?.lastOperation
  if (!connects && !last) return null
  const day = last && formatShortDay(last, currentDay().slice(0, 4))
  const bars = yearBars(year.data?.months ?? [])
  return (
    <section
      aria-label="Mes relevés"
      className={cn(
        'space-y-3 overflow-hidden rounded-[1.4rem] px-[18px] pt-[18px] max-[350px]:px-[14px]',
        (!day || bars.length === 0) && 'pb-[18px]',
      )}
      style={{ background: PALE_CARD }}
    >
      {connects && (
        <BankSection
          banks={banks.data!}
          accounts={accounts}
          openId={bankId}
          onReads={onReads}
        />
      )}
      {day && <DayAndYear day={day} bars={bars} />}
    </section>
  )
}
