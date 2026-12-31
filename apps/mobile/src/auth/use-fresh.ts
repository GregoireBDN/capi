import { useState } from 'react'
import { haptic } from '#/lib/haptics'
import { needsFreshSignIn } from '#/lib/refusal'

type Work = () => Promise<void>

/**
 * Work the API takes only after a sign-in of the last five minutes. `run`
 * tries it; refused for that reason, it is kept and `stale` turns true: the
 * screen then shows `Identity`, whose `onDone` is `again`. Any other failure
 * goes to `onFailure`.
 */
export function useFresh(onFailure: (error: unknown) => void) {
  const [kept, setKept] = useState<Work | null>(null)
  const [busy, setBusy] = useState(false)
  async function run(work: Work) {
    setBusy(true)
    try {
      await work()
    } catch (error) {
      haptic.refused()
      if (needsFreshSignIn(error)) setKept(() => work)
      else onFailure(error)
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    stale: kept !== null,
    run,
    /** Going back: what was asked is dropped. */
    forget: () => setKept(null),
    again: async () => {
      const work = kept
      setKept(null)
      if (work) await run(work)
    },
  }
}
