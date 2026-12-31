import { Button } from '@capi/ui'
import { useNavigate } from '@tanstack/react-router'
import { SendIcon } from 'lucide-react'
import type { AnnouncementPersonDto } from '#/api/types.gen'
import { toast } from '#/lib/toast'
import { persons } from '../pages/persons'
import { ADMIN_PATHS } from '../paths'
import { toSend } from './draft'
import type { Draft } from './draft'
import { useSendMessage } from './queries'

/** The last key, which says to how many. */
export function SendKey({
  draft,
  today,
  reached,
}: {
  draft: Draft
  today: string
  reached: readonly AnnouncementPersonDto[]
}) {
  const navigate = useNavigate()
  const send = useSendMessage()
  const later = draft.startsOn !== null
  const count = persons(reached.length)
  return (
    <Button
      size="xl"
      fullWidth
      disabled={reached.length === 0}
      loading={send.isPending}
      onClick={() =>
        send.mutate(toSend(draft, today), {
          onSuccess: () => {
            toast.success(later ? 'Message prévu' : `Envoyé à ${count}`)
            void navigate({ href: ADMIN_PATHS.messages })
          },
          onError: () => toast.error('Pas envoyé, réessaie'),
        })
      }
    >
      <SendIcon className="size-5" />
      {later ? 'Prévoir pour' : 'Envoyer à'} {count}
    </Button>
  )
}
