import {
  formatCalendarDate,
  formatSignedWholeEuros,
  formatWholeEuros,
} from '@capi/shared/money'
import { LineChart } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { AccountPerformanceDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'

/**
 * « Historique »: the account's value at each statement or update (#360),
 * drawn like the web's phone curve (#1548, the chart rules of #1507): its
 * head says the day, the value in whole euros and what it gained since the
 * first one; the invested amount that counted then (the base, the linked
 * transfers or what was typed, `contributionsHistory`) is a second line,
 * its figure under the curve, never beside the value. A finger along the
 * curve reads another day.
 */
export function History({
  performance,
}: {
  performance: AccountPerformanceDto
}) {
  const theme = useTheme()
  const [active, setActive] = useState<number | null>(null)
  const { snapshots, contributionsHistory } = performance
  if (snapshots.length === 0) return null
  const index = Math.min(active ?? snapshots.length - 1, snapshots.length - 1)
  const point = snapshots[index]
  const investedAt = snapshots.map(
    (snapshot, i) =>
      contributionsHistory[i]?.contributionsCents ??
      snapshot.contributionsCents,
  )
  const invested = investedAt[index]
  const gain = index > 0 ? point.valueCents - snapshots[0].valueCents : null
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>Historique</SectionTitle>
      <Card style={{ paddingVertical: 18, paddingHorizontal: 16, gap: 12 }}>
        {snapshots.length < 2 ? (
          <EmptyState inline icon={LineChart} title="Une seule valeur" />
        ) : (
          <>
            <View accessible>
              <T size={15.5} weight={500} color={theme.muted}>
                {`Valeur · ${formatCalendarDate(point.date)}`}
              </T>
              <View
                style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}
              >
                <T size={22} weight={700} tabular>
                  {`${point.source === 'estimated' ? '≈ ' : ''}${formatWholeEuros(point.valueCents)}`}
                </T>
                {gain !== null && (
                  <T
                    size={16.5}
                    weight={600}
                    tabular
                    color={gain >= 0 ? theme.good : theme.bad}
                  >
                    {formatSignedWholeEuros(gain)}
                  </T>
                )}
              </View>
            </View>
            <TouchCurve
              label="Valeur et montant investi du compte à chaque relevé"
              points={snapshots.map((snapshot) => ({
                cents: snapshot.valueCents,
                label: formatCalendarDate(snapshot.date),
              }))}
              active={active}
              onActive={setActive}
              under={{ cents: investedAt, color: theme.chart2 }}
            />
            {invested !== null && (
              <View
                accessible
                style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}
              >
                <View
                  style={{
                    width: 14,
                    height: 3,
                    borderRadius: 2,
                    backgroundColor: theme.chart2,
                  }}
                />
                <T size={15.5} color={theme.muted}>
                  Investi
                </T>
                <T size={15.5} weight={600} tabular>
                  {formatWholeEuros(invested)}
                </T>
              </View>
            )}
          </>
        )}
      </Card>
    </View>
  )
}
