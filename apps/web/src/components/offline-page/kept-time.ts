import { APP_TIME_ZONE, currentDay } from '@capi/shared/calendar'
import { formatShortDay } from '@capi/shared/period'

const hour = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: APP_TIME_ZONE,
})

/** When figures were read: « 8:31 » today, « 22 déc. » before. */
export function keptTime(at: number, now: Date = new Date()): string {
  const read = new Date(at)
  const day = currentDay(read)
  const today = currentDay(now)
  if (day !== today) return formatShortDay(day, today.slice(0, 4))
  return hour.format(read).replace(/^0/, '')
}

/** « à 8:31 » today, « au 22 déc. » before: beside the figure it dates. */
export function keptSince(at: number, now: Date = new Date()): string {
  const time = keptTime(at, now)
  return `${time.includes(':') ? 'à' : 'au'} ${time}`
}
