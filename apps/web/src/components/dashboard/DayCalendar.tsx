const shortMonth = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

/**
 * Today as a small calendar page before the dashboard's title (the owner's
 * « D1 · Calendrier », 2026-12-11): the month on a primary band, the day in
 * large. `day` is a calendar date, `YYYY-MM-DD`.
 */
export function DayCalendar({ day }: { day: string }) {
  const [year, month, date] = day.split('-').map(Number)
  const label = shortMonth
    .format(new Date(Date.UTC(year, month - 1, date)))
    .toUpperCase()
  return (
    <span
      aria-hidden
      data-testid="day-calendar"
      className="bg-card mr-1 flex w-12 shrink-0 flex-col overflow-hidden rounded-xl text-center shadow-md"
    >
      <span className="bg-primary text-primary-foreground py-0.5 text-[0.6rem] font-bold tracking-wide">
        {label}
      </span>
      <span className="text-xl leading-9 font-bold tabular-nums">{date}</span>
    </span>
  )
}
