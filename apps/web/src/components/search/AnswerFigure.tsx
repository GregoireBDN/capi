import { cn, formatMonthShort } from '@capi/ui'
import { useState } from 'react'
import type { ChartMonth } from '@capi/shared/conversation'
import { barTone, chartMonths, saidFigure } from '@capi/shared/conversation'
import { formatWholeEuros } from '@capi/shared/money'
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
  const { big, inWords, under } = saidFigure(
    reply,
    at === null ? undefined : months.at(at),
  )
  const drawn = {
    label: `${reply.title}, mois par mois`,
    active: at,
    onActive: setAt,
  }
  return (
    <>
      {big !== null && (
        <p
          className={cn(
            'font-figure mt-[10px]',
            inWords
              ? 'text-[min(34px,11cqi)] leading-[1.1] text-balance'
              : 'text-[min(44px,14cqi)] leading-none whitespace-nowrap',
          )}
        >
          {big}
        </p>
      )}
      {under && (
        <p className="text-muted-foreground mt-[6px] text-[15px]">{under}</p>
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
