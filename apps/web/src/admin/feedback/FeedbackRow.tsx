import { cn } from '@capi/ui'
import { ImageOffIcon, MessageCircleQuestionIcon } from 'lucide-react'
import type { FeedbackDto } from '#/api/types.gen'
import { sentLabel } from './sent'
import { KindDisc } from './KindDisc'
import { useFeedbackPicture } from './queries'
import { screenName } from './words'

/** One of them: its picture, its words, who, which page, when. */
export function FeedbackRow({
  feedback,
  now,
  onOpen,
}: {
  feedback: FeedbackDto
  now: Date
  onOpen: () => void
}) {
  const done = feedback.state === 'done'
  const picture = useFeedbackPicture(feedback)
  // A missed question never has one; a page may lack its own.
  const Without =
    feedback.kind === 'answer' ? MessageCircleQuestionIcon : ImageOffIcon
  return (
    <button
      type="button"
      onClick={onOpen}
      className="hover:bg-muted/60 focus-visible:ring-ring/50 rounded-control flex w-full items-center gap-4 px-2.5 py-2.5 text-left outline-none focus-visible:ring-[3px]"
    >
      <span className={cn('relative shrink-0', done && 'opacity-60')}>
        <span className="shadow-glass-sm bg-glass-fill text-muted-foreground grid size-14 place-items-center overflow-hidden rounded-xl [&_svg]:size-5">
          {picture ? (
            <img
              src={picture}
              alt=""
              className="size-full object-cover object-top"
            />
          ) : (
            !feedback.hasPicture && <Without aria-hidden />
          )}
        </span>
        <span className="shadow-glass-sm absolute -right-1.5 -bottom-1.5 rounded-full">
          <KindDisc kind={feedback.kind} />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'line-clamp-2 leading-snug font-medium break-words',
            done && 'text-muted-foreground',
          )}
        >
          {feedback.text ?? 'Une image'}
        </span>
        <span className="text-muted-foreground mt-0.5 block truncate text-xs">
          {`${feedback.name} · ${screenName(feedback)} · ${sentLabel(feedback, now)}`}
        </span>
      </span>
    </button>
  )
}
