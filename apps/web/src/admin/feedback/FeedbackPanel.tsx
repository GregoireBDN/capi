import { Button, ConfirmDialog, IconDisc, Skeleton, cn } from '@capi/ui'
import { FEEDBACK_KINDS } from '@capi/shared/feedback'
import {
  CheckIcon,
  ListTodoIcon,
  RotateCcwIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'
import type { FeedbackDto } from '#/api/types.gen'
import { FORM_SHEET_KEY, FORM_SHEET_WHITE_KEY } from '#/components/sheets'
import { Avatar } from '../charts/bead'
import { useFigures } from '../figures'
import { Panel } from '../pages/parts'
import { KindDisc } from './KindDisc'
import { useFeedbackPicture, useSettleFeedback } from './queries'
import { sentLabel } from './sent'
import { pictureOf } from './words'

/** As wide as its picture needs: a computer's page, a phone's, none. */
const widthOf = ({ hasPicture, platform }: FeedbackDto) =>
  hasPicture &&
  (platform === 'web_computer'
    ? 'data-[side=center]:sm:max-w-[52rem]'
    : 'data-[side=center]:sm:max-w-[34rem]')

/**
 * One of them, whole, and what to do with it: who, the picture, then the
 * words and the keys beside it on a computer (the owner reads them there).
 */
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
      title={
        <Sender
          name={feedback.name}
          about={`${pictureOf(feedback)} · ${sentLabel(feedback, now)}`}
        />
      }
      className={widthOf(feedback) || undefined}
    >
      <div className="flex flex-col gap-4 md:flex-row md:gap-5">
        {feedback.hasPicture && <Picture feedback={feedback} />}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <Words feedback={feedback} />
          <Settle feedback={feedback} onDone={onClose} />
        </div>
      </div>
    </Panel>
  )
}

/** The tester in their colour of every other page. */
function Sender({ name, about }: { name: string; about: string }) {
  const tester = useFigures().data?.testers.find((t) => t.name === name)
  return (
    <span className="flex items-center gap-2.5">
      {tester ? (
        <Avatar tester={tester} />
      ) : (
        <IconDisc monogram={name} color="var(--primary)" />
      )}
      <span className="min-w-0 leading-tight">
        <span className="block truncate">{name}</span>
        <span className="text-muted-foreground mt-0.5 block text-xs font-normal">
          {about}
        </span>
      </span>
    </span>
  )
}

/** The page at its own shape: wide from a computer, tall from a phone. */
function Picture({ feedback }: { feedback: FeedbackDto }) {
  const wide = feedback.platform === 'web_computer'
  const picture = useFeedbackPicture(feedback)
  return (
    <div
      className={cn(
        'shrink-0',
        wide ? 'md:w-[68%]' : 'mx-auto w-[11rem] md:mx-0 md:w-[15rem]',
      )}
    >
      {picture ? (
        <img
          src={picture}
          alt="La page, montants et noms cachés"
          className="shadow-glass-sm w-full rounded-xl"
        />
      ) : (
        <Skeleton
          className={cn(
            'w-full rounded-xl',
            wide ? 'aspect-[8/5]' : 'aspect-[6/13]',
          )}
        />
      )}
    </div>
  )
}

function Words({ feedback: { kind, text } }: { feedback: FeedbackDto }) {
  return (
    <div className="card-surface rounded-card space-y-2.5 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <KindDisc kind={kind} />
        {FEEDBACK_KINDS[kind]}
      </p>
      {text && (
        <p className="leading-snug break-words whitespace-pre-line">{text}</p>
      )}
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
    <div className="mt-auto space-y-2">
      <Button
        variant={settled ? 'secondary' : 'primary'}
        className={settled ? FORM_SHEET_WHITE_KEY : FORM_SHEET_KEY}
        disabled={busy}
        onClick={() => move.mutate({ id, state: settled ? 'new' : 'done' })}
      >
        {settled ? <RotateCcwIcon aria-hidden /> : <CheckIcon aria-hidden />}
        {settled ? 'Rouvrir' : 'Réglé'}
      </Button>
      {state === 'new' && (
        <Button
          variant="secondary"
          className={FORM_SHEET_WHITE_KEY}
          disabled={busy}
          onClick={() => move.mutate({ id, state: 'todo' })}
        >
          <ListTodoIcon aria-hidden />À faire
        </Button>
      )}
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
          <Button variant="danger" className={FORM_SHEET_KEY} disabled={busy}>
            <Trash2Icon aria-hidden />
            Supprimer
          </Button>
        }
      />
    </div>
  )
}
