import { StartClient } from '@tanstack/react-start/client'
import { StrictMode, startTransition } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { onOfflinePage } from '#/lib/network-error'

/**
 * The browser's entry. On `offline.html` (#1295), which the service worker
 * shows when the server can't be reached, there is no server-rendered page to
 * hydrate: only the add screen opens.
 */
if (onOfflinePage()) {
  void import('#/components/offline-page').then(({ openOfflinePage }) =>
    openOfflinePage(),
  )
} else {
  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <StartClient />
      </StrictMode>,
    )
  })
}
