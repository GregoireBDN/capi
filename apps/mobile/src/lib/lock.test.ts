import { expect, it } from 'vitest'
import { LOCK_AFTER_MS, locksOnReturn } from './lock'

it.each([
  ['never left', null, 1_000, false],
  ['back at once', 1_000, 2_000, false],
  ['a minute away', 1_000, 1_000 + LOCK_AFTER_MS, true],
  ['the clock set back', 1_000, 500, true],
])('%s', (_name, leftAt, now, locks) => {
  expect(locksOnReturn(leftAt, now)).toBe(locks)
})
