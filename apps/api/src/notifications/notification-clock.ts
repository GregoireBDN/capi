import { APP_TIME_ZONE, addDays } from '#/common/calendar'
import { HOUR_MS, MINUTE_MS } from '#/common/durations'

/**
 * Wall-clock arithmetic for notifications (#721), in Europe/Paris: quiet
 * hours, the daily digest and reminders are set as minutes after midnight
 * there, whatever the server's time zone.
 */

const parts = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
})

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export interface ParisClock {
  /** The calendar date, `YYYY-MM-DD`. */
  date: string
  /** Minutes after midnight, 0–1439. */
  minute: number
  /** 0 = Monday … 6 = Sunday. */
  weekday: number
}

export function parisClock(now: Date): ParisClock {
  const values = Object.fromEntries(
    parts.formatToParts(now).map((part) => [part.type, part.value]),
  )
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    minute: Number(values.hour) * 60 + Number(values.minute),
    weekday: WEEKDAYS.indexOf(values.weekday),
  }
}

/**
 * The instant `date` at `minute`, Europe/Paris. In the hour skipped by the
 * spring change, the first instant after it.
 */
function parisInstant(date: string, minute: number): Date {
  const wall = Date.parse(`${date}T00:00:00Z`) + minute * MINUTE_MS
  for (const hours of [1, 2]) {
    const candidate = new Date(wall - hours * HOUR_MS)
    const clock = parisClock(candidate)
    if (clock.date === date && clock.minute === minute) return candidate
  }
  // Skipped by the spring change: one hour later is the same wall time + 1 h.
  return new Date(wall - HOUR_MS)
}

/** The next time the Paris clock shows `minute`: now if it shows it now. */
function nextOccurrence(now: Date, minute: number): Date {
  const clock = parisClock(now)
  if (clock.minute === minute) return now
  const today = parisInstant(clock.date, minute)
  if (today.getTime() > now.getTime()) return today
  return parisInstant(addDays(clock.date, 1), minute)
}

/** Whether `minute` falls in the quiet hours from `start` to `end`. */
function inQuietHours(minute: number, start: number, end: number) {
  return start < end
    ? minute >= start && minute < end
    : minute >= start || minute < end
}

export interface DeliveryPreferences {
  quietHoursEnabled: boolean
  quietStartMinute: number
  quietEndMinute: number
  digestEnabled: boolean
  digestMinute: number
}

/** The defaults when the user has saved nothing: 22 h–8 h, no digest. */
export const DEFAULT_PREFERENCES: DeliveryPreferences = {
  quietHoursEnabled: true,
  quietStartMinute: 22 * 60,
  quietEndMinute: 8 * 60,
  digestEnabled: false,
  digestMinute: 19 * 60,
}

/**
 * When a notification goes: at the digest's time when it may wait and the
 * digest is on, then at the end of the quiet hours if that falls in them.
 */
export function deliveryTime(
  now: Date,
  preferences: DeliveryPreferences,
  canWait: boolean,
): { at: Date; digest: boolean } {
  const digest = canWait && preferences.digestEnabled
  let at = digest ? nextOccurrence(now, preferences.digestMinute) : now
  if (
    preferences.quietHoursEnabled &&
    inQuietHours(
      parisClock(at).minute,
      preferences.quietStartMinute,
      preferences.quietEndMinute,
    )
  ) {
    at = nextOccurrence(at, preferences.quietEndMinute)
  }
  return { at, digest }
}
