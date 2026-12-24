import {
  chartRanges,
  historyPoints,
  RANGE_LABELS,
  rangeStart,
  shownRange,
} from '@capi/shared/crypto-account'
import type { Range } from '@capi/shared/crypto-account'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { LineChart } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { AccountPerformanceDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { PillChoice } from '#/ui/PillChoice'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'

/**
 * The account's value over time (#366): one value per day, written by the
 * daily close, then today's live value. A finger along the curve reads a
 * day's value and what was invested then. Read only: a value comes from
 * the holdings and the prices, never typed.
 */
export function AccountEvolution({
  performance,
  today,
}: {
  performance: AccountPerformanceDto
  today: string
}) {
  const theme = useTheme()
  const [chosen, setChosen] = useState<Range>('1y')
  const [active, setActive] = useState<number | null>(null)
  const all = historyPoints(performance)
  if (all.length === 0) return null
  const ranges = chartRanges(all, today)
  const range = shownRange(ranges, chosen)
  const from = rangeStart(range, today)
  const shown = all.filter((point) => point.date >= from)
  const year = today.slice(0, 4)
  // The coins' cost at each value (#296), from the linked movements.
  const invested = new Map(
    performance.contributionsHistory.map((point) => [
      point.date,
      point.contributionsCents,
    ]),
  )
  const point = shown.at(active ?? -1)
  const cost = point ? (invested.get(point.date) ?? null) : null
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>Évolution</SectionTitle>
      <Card style={{ paddingVertical: 18, paddingHorizontal: 16, gap: 14 }}>
        {all.length < 2 || !point ? (
          <EmptyState inline icon={LineChart} title="Courbe dès demain" />
        ) : (
          <>
            <View
              accessible
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: 12,
              }}
            >
              <View style={{ flex: 1 }}>
                <T size={15.5} color={theme.muted}>
                  {point.date === today
                    ? 'Aujourd’hui'
                    : `Au ${formatShortDay(point.date, year)}`}
                </T>
                <T size={22} weight={700} tabular>
                  {formatCents(point.valueCents)}
                </T>
              </View>
              {cost !== null && (
                <T size={15.5} color={theme.muted} tabular>
                  {`Investi ${formatCents(cost)}`}
                </T>
              )}
            </View>
            <TouchCurve
              label="Valeur du compte jour après jour"
              points={shown.map((value) => ({
                cents: value.valueCents,
                label: `Au ${formatShortDay(value.date, year)}`,
              }))}
              active={active}
              onActive={setActive}
            />
            {ranges.length > 1 && (
              <PillChoice
                label="Période"
                centred
                options={ranges.map((value) => ({
                  value,
                  label: RANGE_LABELS[value],
                }))}
                value={range}
                onChange={(value) => {
                  setActive(null)
                  setChosen(value)
                }}
              />
            )}
          </>
        )}
      </Card>
    </View>
  )
}
