import { useState } from 'react'
import type { ContactDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { toast, toastFailed } from '#/ui/Toast'
import { setPayAhead } from './queries'

/** « Régler d’avance » (#1070), turned on and off where it is read. */
export function usePayAhead(contact: ContactDto) {
  // What was just tapped, until the data is read again.
  const [asked, setAsked] = useState<boolean | null>(null)
  return {
    value: asked ?? contact.alwaysPayAhead,
    disabled: asked !== null,
    onChange: (next: boolean) => {
      setAsked(next)
      setPayAhead(contact.id, next)
        .then(
          () =>
            toast({
              text: next
                ? `Règlement d’avance activé · ${contact.name}`
                : `Règlement d’avance arrêté · ${contact.name}`,
            }),
          (error: unknown) => {
            haptic.refused()
            toastFailed(saveFailure(error))
          },
        )
        .finally(() => setAsked(null))
    },
  }
}
