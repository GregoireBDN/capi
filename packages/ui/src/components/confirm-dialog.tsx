'use client'

import { ArrowRightIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import * as React from 'react'

import { QUESTION_TONES } from '@capi/shared/questions'
import type { Question } from '@capi/shared/questions'
import { cn } from '../lib/utils'
import { Button } from './button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from './dialog'
import { IconDisc } from './icon-disc'
import { QUESTION_ICONS } from './question-icons'

/** The thing's own icon and colour, when it has some (a category). */
export interface QuestionLook {
  icon: LucideIcon
  /** Any CSS colour; null: the neutral grey. */
  color: string | null
}

const BADGES = { delete: Trash2Icon, stop: XIcon, do: null }

/** The colour of a thing without one. */
const NEUTRAL = 'var(--muted-foreground)'

/**
 * What the question is about: its icon on its colour, a small red bin (or a
 * cross for what only stops) on its edge.
 */
export function QuestionDisc({
  icon: Icon,
  color,
  act,
  className,
}: QuestionLook & { act: Question['act']; className?: string }) {
  const Badge = BADGES[act]
  return (
    <span aria-hidden className={cn('relative inline-grid', className)}>
      <IconDisc size="hero" color={color ?? NEUTRAL}>
        <Icon />
      </IconDisc>
      {Badge && (
        <span className="bg-destructive text-destructive-foreground absolute -right-1.5 -bottom-1 grid size-[34px] place-items-center rounded-full ring-4 ring-(--panel) [&_svg]:size-[18px]">
          <Badge strokeWidth={2.2} />
        </span>
      )}
    </span>
  )
}

const toneColor = (tone: number | 'primary') =>
  tone === 'primary' ? 'var(--primary)' : `var(--chart-${tone})`

/** The look of a question's subject, or the thing's own. */
export function questionLook(
  { subject }: Question,
  look?: QuestionLook,
): QuestionLook {
  return (
    look ?? {
      icon: QUESTION_ICONS[subject],
      color: toneColor(QUESTION_TONES[subject]),
    }
  )
}

/**
 * Where a deleted thing's content goes: its disc, an arrow with how much
 * moves, and the place chosen, or « Choisir ».
 */
export function QuestionMove({
  from,
  count,
  to,
  label,
  onChoose,
}: {
  from: QuestionLook & { name: string }
  count: number
  /** The place chosen; null: to choose. */
  to: (QuestionLook & { name: string }) | null
  /** Accessible name of the key that chooses (« Déplacer vers »). */
  label: string
  onChoose: () => void
}) {
  const place = to ? (
    <QuestionDisc {...to} act="do" />
  ) : (
    <span
      aria-hidden
      className="bg-card text-primary ring-primary grid size-[80px] place-items-center rounded-full ring-[3px] ring-inset [&_svg]:size-[32px]"
    >
      <PlusIcon strokeWidth={2.4} />
    </span>
  )
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-1">
      <span className={MOVE_END}>
        <QuestionDisc {...from} act="delete" />
        <span className={MOVE_NAME}>{from.name}</span>
      </span>
      <span className="text-muted-foreground flex h-[80px] min-w-14 flex-col items-center justify-center text-[15px] leading-tight font-semibold tabular-nums">
        {new Intl.NumberFormat('fr-FR').format(count)}
        <ArrowRightIcon aria-hidden className="size-7" />
      </span>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label} : ${to?.name ?? 'Choisir'}`}
        onClick={onChoose}
        className={cn(
          MOVE_END,
          'focus-visible:ring-ring/50 rounded-2xl outline-none focus-visible:ring-[3px]',
        )}
      >
        {place}
        <span className={cn(MOVE_NAME, !to && 'text-primary')}>
          {to?.name ?? 'Choisir'}
        </span>
      </button>
    </div>
  )
}

const MOVE_END = 'flex min-w-0 flex-col items-center gap-2'
const MOVE_NAME =
  'line-clamp-2 w-full text-center text-[16px] leading-tight font-semibold wrap-break-word'

type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void | Promise<void>
  /** Its words (`QUESTIONS` of `@capi/shared/questions`), never written here. */
  question: Question
  /** The thing's own icon and colour, over its subject's. */
  look?: QuestionLook
  /** Drawn in place of the icon (`QuestionMove`). */
  art?: React.ReactNode
  /** Something is still to choose. */
  disabled?: boolean
  loading?: boolean
  /** What opens it; left out, `open` alone does. */
  trigger?: React.ReactNode
}

/**
 * The one question before something goes (#1875, the owner's « Au centre »):
 * a small window in the middle, the thing's icon, a title, two keys side by
 * side; one short line at most.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  question,
  look,
  art,
  disabled = false,
  loading = false,
  trigger,
}: ConfirmDialogProps) {
  const { title, about, action, cancel = 'Annuler', act } = question
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        showCloseButton={false}
        className="max-w-[min(400px,calc(100%-2rem))] gap-0 p-5 pt-7 text-center sm:max-w-[400px]"
        {...(about ? {} : { 'aria-describedby': undefined })}
      >
        {art ?? (
          <QuestionDisc
            {...questionLook(question, look)}
            act={act}
            className="mx-auto"
          />
        )}
        <DialogTitle className="mt-4 text-[23px] leading-[1.15] font-semibold tracking-tight text-balance wrap-break-word">
          {title}
        </DialogTitle>
        {about && (
          <DialogDescription className="mt-1.5 text-[16px] leading-snug text-balance">
            {about}
          </DialogDescription>
        )}
        <div className="mt-6 grid grid-cols-2 gap-2.5 max-[359px]:grid-cols-1">
          <DialogClose asChild>
            <Button variant="secondary" className={KEY} disabled={loading}>
              {cancel}
            </Button>
          </DialogClose>
          <Button
            variant={act === 'do' ? 'primary' : 'danger'}
            // One under the other on the smallest phone: the action on top.
            className={cn(KEY, 'max-[359px]:order-first')}
            disabled={disabled}
            loading={loading}
            onClick={onConfirm}
          >
            {act === 'delete' && !loading && <Trash2Icon aria-hidden />}
            {action}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

const KEY = 'h-[52px] w-full px-2 text-[17px]'
