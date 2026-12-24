import { router } from 'expo-router'
import { useState } from 'react'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { toast } from '#/ui/Toast'

/**
 * A panel's one save: `send` does it, then the panel closes on `done`;
 * a failure stays in the panel, in words.
 */
export function usePanelSave(letGo: () => void) {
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
      letGo()
      router.back()
    } catch (problem) {
      haptic.refused()
      setFailure(saveFailure(problem))
      setBusy(false)
    }
  }
  return { busy, failure, save }
}
