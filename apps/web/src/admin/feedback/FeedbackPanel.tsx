import { Button, ConfirmDialog, Skeleton, cn } from '@capi/ui'
import { FEEDBACK_KINDS } from '@capi/shared/feedback'
import {
  CheckIcon,
  ListTodoIcon,
  RotateCcwIcon,
  Trash2Icon,
  UserRoundIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { FeedbackDto } from '#/api/types.gen'
import { Panel } from '../pages/parts'
import { KindDisc } from './KindDisc'
import { useFeedbackPicture, useSettleFeedback } from './queries'
import { sentLabel } from './sent'
import { screenName, whereFrom } from './words'

/** One of them, whole, and what to do with it. */
export function FeedbackPanel({
  feedback,
  now,
  open,
  onClose,
}: {
  /** Kept while the panel closes. */
  feedback: FeedbackDto | null
  now: Date
  open: boolean
  onClose: () => void
}) {
  if (!feedback) return null
  return (
    <Panel
      open={open}
      onClose={onClose}
      title={screenName(feedback)}
      description={`${whereFrom(feedback)} · ${sentLabel(feedback, now)}`}
    >
      <Sent feedback={feedback} />
      <Settle feedback={feedback} onDone={onClose} />
    </Panel>
  )
}

/** The picture at its own shape: tall from a phone, wide from a computer. */
function Sent({ feedback }: { feedback: FeedbackDto }) {
  const wide = feedback.platform === 'web_computer'
  const picture = useFeedbackPicture(feedback)
  const size = wide ? 'w-full' : 'w-[8.4rem] shrink-0 self-start'
  return (
    <div className={cn('flex gap-4', wide && 'flex-col')}>
      {feedback.hasPicture &&
        (picture ? (
          <a
            href={picture}
            download={`retour-${feedback.screen}.jpg`}
            aria-label="Enregistrer l’image"
            className={cn(
              'focus-visible:ring-ring/50 rounded-2xl outline-none focus-visible:ring-[3px]',
              size,
            )}
          >
            <img
              src={picture}
              alt="La page, montants et noms cachés"
              className="shadow-glass-sm w-full rounded-2xl"
            />
          </a>
        ) : (
          <Skeleton
            className={cn(
              'rounded-2xl',
              size,
              wide ? 'aspect-[8/5]' : 'aspect-[6/13]',
            )}
          />
        ))}
      <div className="min-w-0 flex-1 space-y-2.5">
        {feedback.text && (
          <p className="text-base leading-snug font-medium break-words whitespace-pre-line">
            {feedback.text}
          </p>
        )}
        <p className="flex items-center gap-2 text-sm font-semibold">
          <KindDisc kind={feedback.kind} />
          {FEEDBACK_KINDS[feedback.kind]}
        </p>
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className="bg-glass-fill grid size-6 shrink-0 place-items-center rounded-full [&_svg]:size-3.5">
            <UserRoundIcon aria-hidden />
          </span>
          <span className="truncate">{feedback.name}</span>
        </p>
      </div>
    </div>
  )
}

function Settle({
  feedback: { id, state },
  onDone,
}: {
  feedback: FeedbackDto
  onDone: () => void
}) {
  const [asking, setAsking] = useState(false)
  const { move, remove, busy } = useSettleFeedback(() => {
    setAsking(false)
    onDone()
  })
  const settled = state === 'done'
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        {state === 'new' && (
          <Button
            size="lg"
            variant="secondary"
            className="flex-1"
            disabled={busy}
            iconStart={<ListTodoIcon />}
            onClick={() => move.mutate({ id, state: 'todo' })}
          >
            À faire
          </Button>
        )}
        <Button
          size="lg"
          variant={settled ? 'secondary' : 'primary'}
          className="flex-1"
          disabled={busy}
          iconStart={settled ? <RotateCcwIcon /> : <CheckIcon />}
          onClick={() => move.mutate({ id, state: settled ? 'new' : 'done' })}
        >
          {settled ? 'Rouvrir' : 'Réglé'}
        </Button>
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        onConfirm={() => remove.mutate(id)}
        title="Supprimer ce retour ?"
        description="Ses mots et son image. Sans retour."
        confirmLabel="Supprimer"
        variant="danger"
        loading={remove.isPending}
        trigger={
          <Button
            size="lg"
            variant="danger"
            outline
            fullWidth
            disabled={busy}
            iconStart={<Trash2Icon />}
          >
            Supprimer
          </Button>
        }
      />
    </div>
  )
}
