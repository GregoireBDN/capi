// Lengths of time in milliseconds, for timers, cache lifetimes and instants.
// Calendar dates (`YYYY-MM-DD`) move by days with `lib/calendar`, never by
// adding milliseconds across a time zone change.

export const SECOND_MS = 1_000
export const MINUTE_MS = 60 * SECOND_MS
export const HOUR_MS = 60 * MINUTE_MS
export const DAY_MS = 24 * HOUR_MS
