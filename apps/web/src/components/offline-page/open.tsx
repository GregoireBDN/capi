import { Toaster } from '@capi/ui'
import { loadDiscreet } from '@capi/ui/lib/discreet'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ManualTransactionSheet } from '#/components/expenses'
import { TransactionEditorProvider } from '#/components/transactions'
import { savedAddLists } from '#/lib/offline/lists'
import { setQueueOwner } from '#/lib/offline/queue'
import { OfflinePage } from './OfflinePage'
import { offlineQueryClient } from './query-client'

/** As the app's `<body>` (`routes/__root.tsx`). */
const BODY_CLASS =
  'flex min-h-svh flex-col font-sans antialiased [overflow-wrap:anywhere]'

/**
 * Opens Capi in `offline.html` (#1295) for the last user of this phone.
 * Signed out, or never opened online: its static « Hors ligne » stays.
 */
export async function openOfflinePage(): Promise<void> {
  const saved = await savedAddLists().catch(() => undefined)
  if (!saved || saved.value.accounts.length === 0) return
  const { userId, value: lists } = saved
  setQueueOwner(userId)
  loadDiscreet()
  document.documentElement.setAttribute('data-discreet-ready', '')

  document.getElementById('static-screen')?.remove()
  document.getElementById('static-style')?.remove()
  document.body.className = BODY_CLASS
  const root = document.createElement('div')
  root.className = 'flex min-h-svh flex-col'
  document.body.append(root)
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={offlineQueryClient()}>
        <TransactionEditorProvider value={ManualTransactionSheet}>
          <OfflinePage userId={userId} figures={lists.figures} />
        </TransactionEditorProvider>
        <Toaster />
      </QueryClientProvider>
    </StrictMode>,
  )
}
