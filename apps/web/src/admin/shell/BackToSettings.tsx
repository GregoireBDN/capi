import type { ReactNode } from 'react'
import { DefaultPageBack } from '#/components/app-shell'
import { ROUTES } from '#/lib/routes'

/** « ‹ Réglages » on the pages under it, as in Capi. */
export function BackToSettings({ children }: { children: ReactNode }) {
  return (
    <DefaultPageBack back={{ label: 'Réglages', to: ROUTES.settings }}>
      {children}
    </DefaultPageBack>
  )
}
