import { router } from 'expo-router'
import { useState } from 'react'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { toast, toastFailed } from '#/ui/Toast'

/** What a change says once done, and how it is taken back. */
interface Done {
  text: string
  undo?: () => Promise<unknown>
  /** The panel stays open: a title changed. */
  stay?: boolean
}

function undoOf(undo: () => Promise<unknown>) {
  let undone = false
  return {
    label: 'Annuler',
    run: () => {
      if (undone) return
      undone = true
      haptic.key()
      undo()
        .then(refreshAll)
        .then(() => toast({ text: 'Annulé' }))
        .catch((failure: unknown) => toastFailed(saveFailure(failure)))
    },
  }
}

/**
 * One change from a panel of « Dépenses partagées »: the panel closes, the
 * pages read again, a toast says it with « Annuler » when it can be taken
 * back. A refusal stays in the panel, in words.
 */
export function useAct() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function act<TResult>(
    run: () => Promise<TResult>,
    done: (result: TResult) => Done,
  ) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const { text, undo, stay } = done(await run())
      haptic.done()
      if (stay) setBusy(false)
      else router.back()
      void refreshAll()
      toast(undo ? { text, action: undoOf(undo) } : { text })
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
    }
  }
  return { busy, error, act }
}

export type Act = ReturnType<typeof useAct>
