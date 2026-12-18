import { addDays, parisToday } from './calendar'
import { HOUR_MS, MINUTE_MS } from './durations'

/** The instant a Europe/Paris calendar day starts. */
export function parisDayStart(day: string): Date {
  const utcMidnight = Date.parse(`${day}T00:00:00Z`)
  // Paris is one or two hours ahead of UTC.
  for (const hours of [1, 2]) {
    const start = new Date(utcMidnight - hours * HOUR_MS)
    if (
      parisToday(start) === day &&
      parisToday(new Date(start.getTime() - 1)) !== day
    ) {
      return start
    }
  }
  throw new RangeError('Not a calendar day')
}

/** Milliseconds from `now` to the next daily close, `minutes` after midnight. */
export function msUntilNextClose(now: Date, minutes: number): number {
  const tomorrow = addDays(parisToday(now), 1)
  const at = parisDayStart(tomorrow).getTime() + minutes * MINUTE_MS
  const today = parisDayStart(parisToday(now)).getTime() + minutes * MINUTE_MS
  return (now.getTime() < today ? today : at) - now.getTime()
}
