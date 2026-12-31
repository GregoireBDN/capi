import { Button, ConfirmDialog } from '@capi/ui'
import { announcementName, announcementState } from '@capi/shared/announcements'
import { CircleStopIcon } from 'lucide-react'
import { useState } from 'react'
import type { AdminAnnouncementDto } from '#/api/types.gen'
import { DeleteKey, FORM_SHEET_WHITE_KEY } from '#/components/sheets'
import { toast } from '#/lib/toast'
import { Panel } from '../pages/parts'
import { PhonePreview } from './PhonePreview'
import { useMessageImage, useRemoveMessage, useStopMessage } from './queries'
import { aboutOf } from './state'

/** One of them as people see it, to stop or to delete. */
export function MessagePanel({
  message,
  today,
  open,
  onClose,
}: {
  /** Kept while the panel closes. */
  message: AdminAnnouncementDto | null
  today: string
  open: boolean
  onClose: () => void
}) {
  const [asking, setAsking] = useState(false)
  const stop = useStopMessage()
  const remove = useRemoveMessage()
  const image = useMessageImage(message)
  if (!message) return null
  const busy = stop.isPending || remove.isPending
  const said = (words: string) => ({
    onSuccess: () => {
      toast.success(words)
      setAsking(false)
      onClose()
    },
  })
  return (
    <Panel
      open={open}
      onClose={onClose}
      title={announcementName(message)}
      description={aboutOf(message, today)}
    >
      <PhonePreview message={{ ...message, image }} size="panel" />
      <div className="space-y-2">
        {announcementState(message, today) !== 'over' && (
          <Button
            variant="secondary"
            className={FORM_SHEET_WHITE_KEY}
            disabled={busy}
            onClick={() => stop.mutate(message.id, said('Message arrêté'))}
          >
            <CircleStopIcon aria-hidden />
            Arrêter
          </Button>
        )}
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          onConfirm={() => remove.mutate(message.id, said('Message supprimé'))}
          title="Supprimer ce message ?"
          description="Plus personne ne le verra. Sans retour."
          confirmLabel="Supprimer"
          variant="danger"
          loading={remove.isPending}
          trigger={<DeleteKey disabled={busy} />}
        />
      </div>
    </Panel>
  )
}
