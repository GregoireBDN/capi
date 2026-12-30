import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Check, ChevronRight, PiggyBank } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { setAsidePlan, yearEnvelope } from '@capi/shared/set-aside'
import type { YearAhead } from '@capi/shared/year-ahead'
import { haptic } from '#/lib/haptics'
import { envelopesQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

const NARROW = 360

/**
 * « Mettre de côté » (#1250): what the year's charges make a month and,
 * once the envelope « Grosses échéances » exists, what it holds towards the
 * year, a line that opens the envelope (as on the web, #1553). The key
 * opens the panel that puts money in it; nothing is created
 * before « Mettre de côté » there.
 */
export function SetAside({ year }: { year: YearAhead }) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const on = useModules()('envelopes')
  const envelopes = useQuery({ ...envelopesQuery, enabled: on })
  if (!on || !envelopes.data) return null
  const envelope = yearEnvelope(envelopes.data)
  const heldCents = envelope?.totalCents ?? 0
  const plan = setAsidePlan(year, heldCents)
  const monthly = formatWholeEuros(plan.monthlyCents)
  const held = `${formatWholeEuros(heldCents)} de côté`
  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <View
        accessible
        accessibilityLabel={`À mettre de côté : ${monthly} par mois${plan.nowCents > 0 ? '' : '. Tout y est'}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        {width > NARROW && <Disc icon={PiggyBank} color={theme.savings} />}
        <View style={{ flex: 1 }}>
          <T weight={700} tabular>
            {monthly}
          </T>
          <T size={15.5} color={theme.muted}>
            par mois à mettre de côté
          </T>
        </View>
        {plan.nowCents === 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Check size={20} color={theme.good} />
            <T size={16.5} weight={500}>
              Tout y est
            </T>
          </View>
        )}
      </View>
      {plan.nowCents > 0 && (
        <Button
          icon={PiggyBank}
          label="Mettre de côté"
          onPress={() => {
            haptic.open()
            router.push('/mettre-de-cote')
          }}
        />
      )}
      {envelope && (
        <Press
          sink={0.98}
          accessibilityLabel={`${held}, voir l’enveloppe`}
          onPress={() => {
            haptic.open()
            router.push(`/envelopes/${envelope.id}`)
          }}
          style={{
            minHeight: 44,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Meter
              value={heldCents}
              max={year.totalCents}
              color={theme.savings}
              label="De côté pour l’année"
              valueText={held}
            />
          </View>
          <T size={16} tabular>
            {held}
          </T>
          <ChevronRight size={18} color={theme.muted} />
        </Press>
      )}
    </Card>
  )
}
