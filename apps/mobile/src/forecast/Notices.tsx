import { belowThresholdWords, staleWords } from '@capi/shared/forecast'
import { FileUp, History, TriangleAlert } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import type { ForecastDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { openPage } from '#/review/open'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/** A phone this narrow gets « Importer » as its icon alone. */
const NARROW = 360

/** A disc and two short lines in a card. */
function Notice({
  icon,
  title,
  note,
}: {
  icon: LucideIcon
  title: string
  note: string
}) {
  const theme = useTheme()
  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLabel={`${title}. ${note}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <Disc icon={icon} color={theme.amber} size={44} />
        <View style={{ flex: 1 }}>
          <T size={17.5} weight={600} tabular>
            {title}
          </T>
          <T size={15.5} color={theme.muted} tabular>
            {note}
          </T>
        </View>
      </View>
    </Card>
  )
}

/** The projection goes under the threshold: the day it does, and its low. */
export function BelowThreshold({ forecast }: { forecast: ForecastDto }) {
  const words = belowThresholdWords(forecast)
  return words && <Notice icon={TriangleAlert} {...words} />
}

/**
 * The statements stop more than `staleAfterDays` before today (#215): the
 * forecast is only indicative and warns of no low balance. One white line
 * (the owner's « Ligne blanche », 2026-12-30): an amber clock, how far the
 * statements go, and « Importer ». An expense is noted with the tab bar's
 * « + ».
 */
export function Stale({ forecast }: { forecast: ForecastDto }) {
  const theme = useTheme()
  const wide = useWindowDimensions().width >= NARROW
  if (!forecast.stale) return null
  const words = staleWords(forecast)
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        minHeight: 48,
        paddingLeft: 17,
        paddingRight: 15,
        borderRadius: 24,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLabel={`${words.title}. ${words.note}`}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 }}
      >
        <History size={18} color={theme.amber} />
        <T
          size={16.5}
          weight={600}
          tabular
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {words.title}
        </T>
      </View>
      <Press
        sink={0.94}
        hitSlop={8}
        accessibilityRole="link"
        accessibilityLabel="Importer un relevé"
        onPress={() => openPage('/import')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
      >
        <FileUp size={18} color={theme.primary} />
        {wide && (
          <T size={16.5} weight={600} color={theme.primary}>
            Importer
          </T>
        )}
      </Press>
    </View>
  )
}
