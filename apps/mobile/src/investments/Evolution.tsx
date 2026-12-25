import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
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
 * The account's value at each statement or update (#360): a finger along
 * the curve reads a day's value and the invested amount that counted then
 * (the base, the linked transfers or what was typed, `contributionsHistory`).
 * The web's second curve (invested) is words here, like a crypto account's.
 */
export function Evolution({
  performance,
  today,
}: {
  performance: AccountPerformanceDto
  today: string
}) {
  const theme = useTheme()
  const [active, setActive] = useState<number | null>(null)
  const { snapshots, contributionsHistory } = performance
  if (snapshots.length === 0) return null
  const year = today.slice(0, 4)
  const index = active ?? snapshots.length - 1
  const point = snapshots[index]
  const invested =
    contributionsHistory[index]?.contributionsCents ?? point.contributionsCents
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle>Évolution</SectionTitle>
      <Card style={{ paddingVertical: 18, paddingHorizontal: 16, gap: 14 }}>
        {snapshots.length < 2 ? (
          <EmptyState inline icon={LineChart} title="Une seule valeur" />
        ) : (
          <>
            <View
              accessible
              style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}
            >
              <View style={{ flex: 1 }}>
                <T size={15.5} color={theme.muted}>
                  {`Au ${formatShortDay(point.date, year)}`}
                </T>
                <T size={22} weight={700} tabular>
                  {`${point.source === 'estimated' ? '≈ ' : ''}${formatCents(point.valueCents)}`}
                </T>
              </View>
              {invested !== null && (
                <T size={15.5} color={theme.muted} tabular>
                  {`Investi ${formatCents(invested)}`}
                </T>
              )}
            </View>
            <TouchCurve
              label="Valeur du compte à chaque relevé"
              points={snapshots.map((snapshot) => ({
                cents: snapshot.valueCents,
                label: `Au ${formatShortDay(snapshot.date, year)}`,
              }))}
              active={active}
              onActive={setActive}
            />
          </>
        )}
      </Card>
    </View>
  )
}
