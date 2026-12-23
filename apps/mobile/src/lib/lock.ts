/** Away for less than this, the app opens where it was. */
export const LOCK_AFTER_MS = 60_000

/** Whether coming back asks for Face ID. A clock set back counts as long. */
export function locksOnReturn(leftAt: number | null, now: number): boolean {
  if (leftAt === null) return false
  return now < leftAt || now - leftAt >= LOCK_AFTER_MS
}
