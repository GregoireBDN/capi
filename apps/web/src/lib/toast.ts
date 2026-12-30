import { toastLines } from '@capi/shared/toast-lines'
import { toast as sonner } from 'sonner'
import type { ExternalToast } from 'sonner'
import { EXAMPLE_ONLY, lookingAtExample } from '#/lib/example'

type Kind = 'success' | 'error' | 'info' | 'warning'

function actionLabel(options: ExternalToast | undefined): string | undefined {
  const action = options?.action
  return action && typeof action === 'object' && 'label' in action
    ? String(action.label)
    : undefined
}

/**
 * A toast in its one or two lines (#1628): too long for this screen, its text
 * is cut at its « · », « : » or comma, the rest under it as the description.
 */
const say = (kind: Kind) => (text: string, options?: ExternalToast) => {
  // « Voir un exemple » (#1538): nothing is saved there, so what did not
  // work is said once, as what it is.
  if (kind === 'error' && lookingAtExample())
    return sonner.info(EXAMPLE_ONLY, { id: 'example' })
  const { title, detail } = options?.description
    ? { title: text }
    : toastLines(text, {
        screen: window.innerWidth,
        action: actionLabel(options),
      })
  if (detail) return sonner[kind](title, { ...options, description: detail })
  return options ? sonner[kind](title, options) : sonner[kind](title)
}

/** Every toast of the web app goes through here, never through Sonner. */
export const toast = {
  success: say('success'),
  error: say('error'),
  info: say('info'),
  warning: say('warning'),
  dismiss: (id?: string | number) => sonner.dismiss(id),
}
