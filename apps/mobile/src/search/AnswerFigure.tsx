import { useState } from 'react'
import { View } from 'react-native'
import { barTone, chartMonths, saidFigure } from '@capi/shared/conversation'
import type { ChartMonth } from '@capi/shared/conversation'
import { formatWholeEuros } from '@capi/shared/money'
import type { AssistantReplyDto } from '#/api/types.gen'
import { monthShort } from '#/lib/months'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { TouchBars } from '#/ui/TouchBars'
import { TouchCurve } from '#/ui/TouchCurve'

/**
 * The figure of an answer and what it is; over several months (#1674), the
 * chart too: a finger along it puts its month in the figure's place.
 */
export function AnswerFigure({
  reply,
  color,
}: {
  reply: AssistantReplyDto
  /** The category's, else what the bars count has its own. */
  color?: string
}) {
  const theme = useTheme()
  const [at, setAt] = useState<number | null>(null)
  const months = reply.chart ? chartMonths(reply.chart) : []
  const { big, inWords, under } = saidFigure(
    reply,
    at === null ? undefined : months.at(at),
  )
  return (
    <>
      {big !== null && (
        <T
          size={inWords ? 34 : 44}
          weight="figure"
          tabular
          maxFontSizeMultiplier={1}
          adjustsFontSizeToFit
          numberOfLines={inWords ? 2 : 1}
          style={{ marginTop: 8 }}
        >
          {big}
        </T>
      )}
      {under && (
        <T size={16} color={theme.muted} style={{ marginTop: 2 }}>
          {under}
        </T>
      )}
      {reply.chart && (
        <View style={{ marginTop: 14 }}>
          {reply.chart.shape === 'curve' ? (
            <TouchCurve
              label={`${reply.title}, mois par mois`}
              points={months.map(({ cents: worth, label }) => ({
                cents: worth ?? 0,
                label,
              }))}
              active={at}
              onActive={setAt}
            />
          ) : (
            <TouchBars
              label={`${reply.title}, mois par mois`}
              active={at}
              onActive={setAt}
              columns={months.map((month) =>
                column(month, {
                  usual: color ?? theme[barTone(reply.about?.intent)],
                  below: theme.over,
                }),
              )}
            />
          )}
        </View>
      )}
    </>
  )
}

function column(
  { month, cents, label, partial }: ChartMonth,
  { usual, below }: { usual: string; below: string },
) {
  return {
    key: month,
    short: monthShort(month),
    label: `${label}, ${cents === null ? 'pas de relevé' : formatWholeEuros(cents)}`,
    bars: [{ cents: cents ?? 0, color: (cents ?? 0) < 0 ? below : usual }],
    unfinished: partial,
  }
}
