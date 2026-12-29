import { formatMonthShort } from '@capi/ui'
import { useState } from 'react'
import type { ChartMonth } from '@capi/shared/conversation'
import { barTone, chartMonths } from '@capi/shared/conversation'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import type { AssistantReplyDto } from '#/api/types.gen'
import { TouchBars, TouchCurve } from '#/components/shared'

/**
 * The figure of an answer and what it is; over several months (#1674), the
 * chart too: touched, it puts its month in the figure's place.
 */
export function AnswerFigure({
  reply,
  color,
}: {
  reply: AssistantReplyDto
  /** The category's, else what the bars count has its own. */
  color?: string
}) {
  const [at, setAt] = useState<number | null>(null)
  const { chart } = reply
  const months = chart ? chartMonths(chart) : []
  const marked = at === null ? undefined : months.at(at)
  const cents = marked ? marked.cents : reply.amountCents
  const caption = marked ? marked.label : reply.caption
  const drawn = {
    label: `${reply.title}, mois par mois`,
    active: at,
    onActive: setAt,
  }
  return (
    <>
      {reply.amountCents !== null && (
        <p className="font-figure mt-[10px] text-[min(44px,14cqi)] leading-none whitespace-nowrap">
          {cents === null ? '–' : formatCents(cents)}
        </p>
      )}
      {caption && (
        <p className="text-muted-foreground mt-[6px] text-[15px]">{caption}</p>
      )}
      {chart && (
        <div className="mt-[16px]">
          {chart.shape === 'curve' ? (
            <TouchCurve
              {...drawn}
              testId="answer"
              scale={false}
              points={months.map(({ cents: worth, label }) => ({
                cents: worth ?? 0,
                label,
              }))}
            />
          ) : (
            <TouchBars
              {...drawn}
              columns={months.map((month) =>
                column(
                  month,
                  color ?? `var(--chart-${barTone(reply.about?.intent)})`,
                ),
              )}
            />
          )}
        </div>
      )}
    </>
  )
}

function column({ month, cents, label, partial }: ChartMonth, usual: string) {
  return {
    key: month,
    short: formatMonthShort(month),
    label: `${label}, ${cents === null ? 'pas de relevé' : formatWholeEuros(cents)}`,
    cents: cents ?? 0,
    color: (cents ?? 0) < 0 ? 'var(--chart-over)' : usual,
    unfinished: partial,
  }
}
