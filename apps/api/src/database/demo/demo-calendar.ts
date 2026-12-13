import { daysInMonth } from '#/common/calendar'

/**
 * The demo's dice and calendar: a seeded PRNG (the same `today` gives the
 * same data) and the days of a month.
 */

/** mulberry32: small, fast, good enough for fake data. */
function createRandom(seed: number) {
  let state = seed >>> 0
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    /** Integer in [min, max]. */
    int: (min: number, max: number) =>
      min + Math.floor(next() * (max - min + 1)),
    pick: <T>(items: readonly T[]): T =>
      items[Math.floor(next() * items.length)],
    chance: (p: number) => next() < p,
  }
}
type Random = ReturnType<typeof createRandom>

function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`
}

function dayIn(month: string, day: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = Math.min(day, daysInMonth(y, m))
  return `${month.slice(0, 7)}-${String(d).padStart(2, '0')}`
}

function lastDayOf(month: string): string {
  return dayIn(month, 31)
}

/** Monday to Friday days of a month (one titre-restaurant each). */
function workingDays(month: string): number {
  const [y, m] = month.split('-').map(Number)
  let count = 0
  for (let d = 1; d <= daysInMonth(y, m); d++) {
    const weekDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
    if (weekDay !== 0 && weekDay !== 6) count++
  }
  return count
}

/** `DDMM` of a card label. */
function ddmm(date: string): string {
  return `${date.slice(8, 10)}${date.slice(5, 7)}`
}

export {
  createRandom,
  dayIn,
  ddmm,
  lastDayOf,
  monthStart,
  workingDays,
  type Random,
}
