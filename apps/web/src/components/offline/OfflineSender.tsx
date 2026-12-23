import { ConfirmDialog } from '@capi/ui'
import { useEffect, useRef, useState } from 'react'
import { pendingEntries, setLeavingQuestion } from '#/lib/offline/queue'
import { plural } from '@capi/shared/plural'
import { useKeptLists } from './use-kept-lists'
import { useSender } from './use-sender'

/**
 * Mounted once by the signed-in layout (#1294): sends what waits on the
 * phone, keeps what adding needs offline (#1294), and asks before a sign-out
 * that would lose what waits.
 */
export function OfflineSender({ userId }: { userId: string }) {
  useSender(userId)
  useKeptLists(userId)
  const [waiting, setWaiting] = useState(0)
  const answer = useRef<((leave: boolean) => void) | null>(null)

  useEffect(() => {
    setLeavingQuestion(async () => {
      const count = (await pendingEntries(userId).catch(() => [])).length
      if (count === 0) return true
      setWaiting(count)
      return new Promise<boolean>((resolve) => (answer.current = resolve))
    })
    return () => setLeavingQuestion(null)
  }, [userId])

  function reply(leave: boolean) {
    setWaiting(0)
    answer.current?.(leave)
    answer.current = null
  }

  return (
    <ConfirmDialog
      open={waiting > 0}
      onOpenChange={(open) => {
        if (!open) reply(false)
      }}
      onConfirm={() => reply(true)}
      variant="danger"
      title={`${plural(waiting, 'opération')} en attente`}
      description="Pas encore dans Capi : se déconnecter les supprime de ce téléphone."
      confirmLabel="Supprimer et se déconnecter"
    />
  )
}
