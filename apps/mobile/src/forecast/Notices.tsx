import { belowThresholdWords, staleWords } from '@capi/shared/forecast'
import { router } from 'expo-router'
import { FileUp, History, Plus, TriangleAlert } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { ForecastDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { openPage } from '#/review/open'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'

const NARROW = 360

/** A disc, two short lines, at most a pair of keys under them. */
function Notice({
  icon,
  title,
  note,
  children,
}: {
  icon: LucideIcon
  title: string
  note: string
  children?: ReactNode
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
      {children}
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
 * forecast is only indicative and warns of no low balance. One line and two
 * keys (owner, 2026-12-18: « on a la flemme de lire »): import a statement,
 * or note an expense.
 */
export function Stale({ forecast }: { forecast: ForecastDto }) {
  // A narrow phone keeps the room for the two words.
  const small = useWindowDimensions().width < NARROW
  if (!forecast.stale) return null
  return (
    <Notice icon={History} {...staleWords(forecast)}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            icon={small ? undefined : FileUp}
            label="Importer"
            onPress={() => openPage('/import')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            kind="quiet"
            icon={small ? undefined : Plus}
            label="Dépense"
            onPress={() => {
              haptic.open()
              router.push('/ajouter')
            }}
          />
        </View>
      </View>
    </Notice>
  )
}
