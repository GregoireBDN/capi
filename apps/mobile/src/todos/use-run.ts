import { useState } from 'react'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { toast, toastFailed } from '#/ui/Toast'

/** What was done, said at the top with its undo. */
export interface Done {
  text: string
  undo?: () => Promise<unknown>
}

/**
 * One write of a card at a time: `busy` names the key that turns, the
 * answer or the refusal is said in a toast.
 */
export function useRun<TKey extends string = 'save'>() {
  const [busy, setBusy] = useState<TKey | null>(null)
  async function run(key: TKey, write: () => Promise<Done>) {
    if (busy) return
    setBusy(key)
    try {
      const { text, undo } = await write()
      haptic.done()
      toast({ text, action: undo && undoKey(undo) })
    } catch (failure) {
      haptic.refused()
      toastFailed(saveFailure(failure))
    } finally {
      setBusy(null)
    }
  }
  return { busy, run }
}

const undoKey = (undo: () => Promise<unknown>) => ({
  label: 'Annuler',
  run: () => {
    haptic.key()
    undo().catch((failure: unknown) => {
      haptic.refused()
      toastFailed(saveFailure(failure))
    })
  },
})
