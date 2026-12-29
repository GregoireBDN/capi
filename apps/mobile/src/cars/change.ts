import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { toastFailed } from '#/ui/Toast'

/**
 * A change saved at once, where it is tapped (a mode, a car of a fill,
 * « × 4 »): the pages read again; refused, `back` puts the screen as it
 * was and a toast says why. Answers whether it was saved.
 */
export function change(run: () => Promise<unknown>, back?: () => void) {
  return run()
    .then(async () => {
      await refreshAll()
      return true
    })
    .catch((failure: unknown) => {
      haptic.refused()
      back?.()
      toastFailed(saveFailure(failure))
      return false
    })
}
