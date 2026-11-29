import { cn } from '@capi/ui'
import type { CoverageMonth, MonthCoverage } from './import-coverage'

const BAR: Record<MonthCoverage, string> = {
  full: 'bg-success',
  partial: 'bg-success/40',
  gap: 'bg-destructive/15 border-destructive/70 border border-dashed',
  before: 'bg-muted',
  current: 'border-muted-foreground/40 border border-dashed',
}

const SPOKEN: Record<MonthCoverage, string> = {
  full: 'importé',
  partial: 'en partie',
  gap: 'manquant',
  before: 'avant le premier import',
  current: 'en cours',
}

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

function date(month: string): Date {
  return new Date(`${month}-01T00:00:00Z`)
}

/**
 * An account's last months as bars (#540): green imported, light green in
 * part, dashed red missing. The month's initial under each bar.
 */
export function MonthStrip({ months }: { months: readonly CoverageMonth[] }) {
  return (
    <ol
      aria-label="Mois importés"
      className="grid gap-1"
      style={{
        gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))`,
      }}
    >
      {months.map(({ month, coverage }) => (
        <li
          key={month}
          data-coverage={coverage}
          className="flex flex-col items-center gap-0.5"
        >
          <span
            aria-hidden
            className={cn('h-4 w-full rounded-sm', BAR[coverage])}
          />
          <span
            aria-hidden
            className="text-muted-foreground text-[0.55rem] leading-none uppercase"
          >
            {monthName.format(date(month)).charAt(0)}
          </span>
          <span className="sr-only">
            {monthName.format(date(month))} : {SPOKEN[coverage]}
          </span>
        </li>
      ))}
    </ol>
  )
}

const TRACK: Record<MonthCoverage, string | undefined> = {
  full: 'bg-success',
  partial: 'bg-success/50',
  gap: 'bg-destructive',
  before: undefined,
  current: undefined,
}

/**
 * The same months as one bar (#540, the owner's « Une barre » for an
 * account's row): green imported, a red piece where a month is missing.
 */
export function MonthTrack({ months }: { months: readonly CoverageMonth[] }) {
  return (
    <ol
      aria-label="Mois importés"
      className="bg-muted flex h-2.5 w-full overflow-hidden rounded-full"
    >
      {months.map(({ month, coverage }) => (
        <li
          key={month}
          data-coverage={coverage}
          className={cn('h-full flex-1', TRACK[coverage])}
        >
          <span className="sr-only">
            {monthName.format(date(month))} : {SPOKEN[coverage]}
          </span>
        </li>
      ))}
    </ol>
  )
}
