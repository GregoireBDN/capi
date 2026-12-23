import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { afterManualExpenseChanged } from '#/components/expenses'
import { onQueueChanged, setQueueOwner } from '#/lib/offline/queue'
import type { SendReport } from '#/lib/offline/send'
import { plural } from '@capi/shared/plural'
import { ROUTES } from '#/lib/routes'
import { createSender } from './sender'

type Page = typeof ROUTES.toConfirm | typeof ROUTES.transactions

/** Says what was sent or refused, with the page to look at. */
function announce(
  { sent, toConfirm, refused }: SendReport,
  open: (page: Page) => void,
) {
  if (sent > 0) {
    const check = {
      description: 'Déjà sur un relevé ?',
      action: { label: 'Vérifier', onClick: () => open(ROUTES.toConfirm) },
    }
    toast.success(
      `${plural(sent, 'opération')} ${sent > 1 ? 'envoyées' : 'envoyée'}`,
      toConfirm > 0 ? check : undefined,
    )
  }
  if (refused > 0) {
    toast.error(`${plural(refused, 'opération')} à corriger avant l’envoi`, {
      action: { label: 'Voir', onClick: () => open(ROUTES.transactions) },
    })
  }
}

/**
 * Sends what waits (#1294) at launch, when Capi comes back to the front or
 * online, after a change, and on a spaced retry while in front: iOS has no
 * way to send from the background.
 */
export function useSender(userId: string) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  useEffect(() => {
    setQueueOwner(userId)
    const sender = createSender(userId, (report) => {
      announce(report, (to) => void navigate({ to }))
      if (report.sent === 0) return
      void afterManualExpenseChanged(queryClient)
      void queryClient.invalidateQueries({ queryKey: ['capture'] })
    })
    const stopListening = onQueueChanged(() => {
      void queryClient.invalidateQueries({ queryKey: ['offline'] })
      sender.queueChanged()
    })
    window.addEventListener('online', sender.retryNow)
    window.addEventListener('pageshow', sender.retryNow)
    document.addEventListener('visibilitychange', sender.retryNow)
    sender.retryNow()
    return () => {
      sender.stop()
      stopListening()
      setQueueOwner(null)
      window.removeEventListener('online', sender.retryNow)
      window.removeEventListener('pageshow', sender.retryNow)
      document.removeEventListener('visibilitychange', sender.retryNow)
    }
  }, [userId, queryClient, navigate])
}
