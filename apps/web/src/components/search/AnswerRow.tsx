import type { ReactNode } from 'react'
import { cn } from '@capi/ui'
import { answerRow } from '@capi/shared/answer-row'
import type { AssistantReplyDto, AssistantRowDto } from '#/api/types.gen'
import { DayMark } from './DayMark'

/** Every mark at one size, in a bubble: a person's is larger elsewhere. */
export const MARK = 'grid size-[40px] shrink-0 place-items-center *:size-[40px]'

/** One line under a figure: a thing with its mark, an operation, a fact. */
export function AnswerRow({
  row,
  reply,
  color,
  mark,
  onOpen,
}: {
  row: AssistantRowDto
  reply: AssistantReplyDto
  /** The answer's. */
  color: string
  /** The thing's own; an operation has its day instead, a fact none. */
  mark?: ReactNode
  /** Without it, the line is only read. */
  onOpen?: () => void
}) {
  const { day, isFact, under, value } = answerRow(row, reply)
  const Line = onOpen ? 'button' : 'div'
  return (
    <li>
      <Line
        {...(onOpen && { type: 'button', onClick: onOpen })}
        className={cn(
          'flex min-h-[48px] w-full items-center gap-[10px] rounded-[14px] px-[8px] text-left text-[16px]',
          onOpen &&
            'active:bg-accent md:hover:bg-month-band focus-visible:ring-ring/85 outline-none focus-visible:ring-3',
        )}
      >
        {!isFact && (
          <span aria-hidden className={MARK}>
            {day ? <DayMark day={day} color={color} /> : mark}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'leading-snug font-medium',
              // An operation is told by its first words, a fact by all.
              day ? 'block truncate' : 'line-clamp-2',
            )}
          >
            {row.name}
          </span>
          {day && <span className="sr-only">, {day.spoken}</span>}
          {under && (
            <span
              aria-hidden={day !== null}
              className="text-muted-foreground line-clamp-2 text-[13px] leading-snug"
            >
              {under}
            </span>
          )}
        </span>
        {value && <span className="shrink-0 tabular-nums">{value}</span>}
      </Line>
    </li>
  )
}
