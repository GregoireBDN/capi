import { useState } from 'react'
import { haptic } from '#/lib/haptics'
import { authFailure } from './failure'

/**
 * One try at a time, and why it failed. `run` answers whether it passed;
 * `wrong` is what a refused password or code reads.
 */
export function useAttempt() {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  async function run(
    work: () => Promise<unknown>,
    wrong: string,
    /** Takes the failure instead of showing it, when it answers true. */
    handled?: (error: unknown) => boolean,
  ): Promise<boolean> {
    setBusy(true)
    setFailure(null)
    try {
      await work()
      return true
    } catch (error) {
      haptic.refused()
      if (!handled?.(error)) setFailure(authFailure(error, wrong))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, failure, setFailure, run }
}
