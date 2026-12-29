import { Button } from '@capi/ui'
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from 'lucide-react'

/* The month's head of `DayStrip` and `DayCalendar`: local midnights of calendar days, as the
   date picker reads them, never through a time zone. */

/** The picker's local date back to `YYYY-MM-DD`. */
export function fromLocal(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}

const MONTH_YEAR = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
})
const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'long' })
const SHORT_MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short' })

/** How far back the years go. */
const YEARS_BACK = 50

interface MonthHeadProps {
  /** The first of the month shown. */
  month: Date
  onMonth: (month: Date) => void
  /** Today in Europe/Paris: no month after its own. */
  today: string
  /** The month and the year are lists: the day may be years back (#1556). */
  distant?: boolean
}

/** ‹ › then the month's name, or its month and its year to choose. */
export function MonthHead({
  month,
  onMonth,
  today,
  distant = false,
}: MonthHeadProps) {
  const show = (year: number, index: number) => {
    const next = new Date(year, index, 1)
    onMonth(
      fromLocal(next) > today
        ? new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, 1)
        : next,
    )
  }
  const year = month.getFullYear()
  const index = month.getMonth()
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        iconOnly
        className="rounded-full"
        aria-label="Mois précédent"
        title="Mois précédent"
        onClick={() => show(year, index - 1)}
      >
        <ChevronLeftIcon />
      </Button>
      <Button
        type="button"
        variant="secondary"
        iconOnly
        className="rounded-full"
        aria-label="Mois suivant"
        title="Mois suivant"
        disabled={fromLocal(month).slice(0, 7) >= today.slice(0, 7)}
        onClick={() => show(year, index + 1)}
      >
        <ChevronRightIcon />
      </Button>
      {distant ? (
        <MonthAndYear month={month} today={today} onChange={show} />
      ) : (
        <p
          className="min-w-0 flex-1 truncate px-2 text-[19px] font-semibold first-letter:uppercase"
          aria-live="polite"
        >
          {MONTH_YEAR.format(month)}
        </p>
      )}
    </>
  )
}

function MonthAndYear({
  month,
  today,
  onChange,
}: {
  month: Date
  today: string
  onChange: (year: number, index: number) => void
}) {
  const year = month.getFullYear()
  const index = month.getMonth()
  const lastYear = Number(today.slice(0, 4))
  const lastMonth = year === lastYear ? Number(today.slice(5, 7)) - 1 : 11
  return (
    <div className="flex min-w-0 flex-1 items-center">
      <Choice
        label="Choisir le mois"
        value={index}
        onChange={(next) => onChange(year, next)}
        options={Array.from({ length: lastMonth + 1 }, (_, i) => ({
          value: i,
          text: MONTH.format(new Date(year, i, 1)),
        }))}
      >
        {SHORT_MONTH.format(month)}
      </Choice>
      <Choice
        label="Choisir l'année"
        value={year}
        onChange={(next) => onChange(next, index)}
        options={Array.from({ length: YEARS_BACK + 1 }, (_, i) => ({
          value: lastYear - i,
          text: String(lastYear - i),
        }))}
      >
        {year}
      </Choice>
    </div>
  )
}

/** A word that opens the phone's own list, laid over it. */
function Choice({
  label,
  value,
  options,
  onChange,
  children,
}: {
  label: string
  value: number
  options: readonly { value: number; text: string }[]
  onChange: (value: number) => void
  children: React.ReactNode
}) {
  return (
    <span className="has-focus-visible:ring-ring/50 relative flex h-11 shrink-0 items-center gap-0.5 rounded-xl px-1 text-[17px] font-semibold has-focus-visible:ring-[3px]">
      <span
        aria-hidden
        className="block whitespace-nowrap first-letter:uppercase"
      >
        {children}
      </span>
      <ChevronDownIcon
        aria-hidden
        className="text-muted-foreground size-[14px] shrink-0"
      />
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="absolute inset-0 w-full cursor-pointer text-[16px] opacity-0"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.text}
          </option>
        ))}
      </select>
    </span>
  )
}
