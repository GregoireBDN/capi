import { IconDisc, cn } from '@capi/ui'
import type { AnswerDay } from '@capi/shared/answer-day'

/**
 * The day of an operation in an answer, its mark like a page of a calendar
 * (the owner, 2026-12-30): the month under it when the answer does not say it.
 */
export function DayMark({
  day: { day, month },
  color,
}: {
  day: AnswerDay
  /** The answer's. */
  color: string
}) {
  return (
    <IconDisc
      size="lg"
      shape="tile"
      tone="tint"
      color={color}
      className="content-center"
    >
      <span
        className={cn(
          'font-figure leading-none',
          month ? 'text-[18px]' : 'text-[21px]',
        )}
      >
        {day}
      </span>
      {month && <span className="mt-[2px] text-[11px]">{month}</span>}
    </IconDisc>
  )
}
