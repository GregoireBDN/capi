import { router } from 'expo-router'
import { useState } from 'react'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import type { Leaving } from '#/ui/Sheet'
import { toast } from '#/ui/Toast'

/**
 * A panel's one save: `send` does it, then the panel closes on `done`;
 * a failure stays in the panel, in words.
 */
export function usePanelSave(
  letGo: () => void,
  leaving: Leaving = (leave) => leave(),
) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  async function save(send: () => Promise<unknown>, done: string) {
    if (busy) return
    setBusy(true)
    setFailure(undefined)
    try {
      await send()
      haptic.done()
      toast({ text: done })
      leaving(() => {
        letGo()
        router.back()
      })
    } catch (problem) {
      haptic.refused()
      setFailure(saveFailure(problem))
      setBusy(false)
    }
  }
  return { busy, failure, save }
}
