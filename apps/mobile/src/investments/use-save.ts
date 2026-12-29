import { router } from 'expo-router'
import { useState } from 'react'
import { Keyboard } from 'react-native'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { toast, toastFailed } from '#/ui/Toast'
import { afterInvestmentChanged } from './queries'

/**
 * One save of an investment panel: the keys go busy, the figures are read
 * again, a toast says what was done (with « Annuler » when it can be taken
 * back), then the panel closes or turns back. A refusal stays in the panel.
 */
export function useSave(onDone: () => void = () => router.back()) {
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  async function run(
    change: () => Promise<unknown>,
    said: string,
    undo?: () => Promise<unknown>,
  ) {
    if (busy) return
    setBusy(true)
    setRefusal(null)
    try {
      await change()
      haptic.done()
      void afterInvestmentChanged()
      toast({
        text: said,
        action: undo && {
          label: 'Annuler',
          run: () =>
            void undo()
              .then(afterInvestmentChanged)
              .catch((failure: unknown) => toastFailed(saveFailure(failure))),
        },
      })
      Keyboard.dismiss()
      setBusy(false)
      onDone()
    } catch (failure) {
      haptic.refused()
      setRefusal(saveFailure(failure))
      setBusy(false)
    }
  }
  return { busy, refusal, run }
}
