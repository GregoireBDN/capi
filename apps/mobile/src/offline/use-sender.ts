import { refusedText, sentText } from '@capi/shared/offline-queue'
import type { PendingEntry, SendReport } from '@capi/shared/offline-queue'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { queue } from '#/lib/offline/phone'
import { refreshAll } from '#/lib/queries'
import { toast } from '#/ui/Toast'
import { createSender } from './sender'

/** Says what was sent or refused, with the page to look at. */
function announce({ sent, toConfirm, refused }: SendReport) {
  if (refused > 0)
    return toast({
      text: refusedText(refused),
      action: { label: 'Voir', run: () => router.navigate('/transactions') },
    })
  if (sent === 0) return
  toast({
    text: sentText(sent),
    // Already on a statement? They wait in « À confirmer ».
    action:
      toConfirm > 0
        ? { label: 'Vérifier', run: () => router.navigate('/to-confirm') }
        : undefined,
  })
}

/**
 * Sends what waits (#1353) when Capi opens, when it comes back to the front,
 * after a change, and on a spaced retry while in front.
 */
export function useSender(userId: string) {
  useEffect(() => {
    queue.setOwner(userId)
    const sender = createSender(userId, (report) => {
      announce(report)
      if (report.sent > 0) void refreshAll()
    })
    const stopListening = queue.onChanged(sender.queueChanged)
    const state = AppState.addEventListener('change', sender.retryNow)
    sender.retryNow()
    return () => {
      sender.stop()
      stopListening()
      state.remove()
    }
  }, [userId])
}

/** What waits on this phone, of the user it is open on. */
export function usePending(): PendingEntry[] {
  const [entries, setEntries] = useState<PendingEntry[]>([])
  useEffect(() => {
    let mounted = true
    const show = (found: PendingEntry[]) => {
      if (mounted) setEntries(found)
    }
    function read() {
      const owner = queue.owner()
      if (!owner) return show([])
      queue.pending(owner).then(show, () => undefined)
    }
    read()
    const stop = queue.onChanged(read)
    return () => {
      mounted = false
      stop()
    }
  }, [])
  return entries
}
