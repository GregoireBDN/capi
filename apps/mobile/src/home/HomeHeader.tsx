import { currentDay } from '@capi/shared/calendar'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { dayNumber, longDay, shortMonth, weekday } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { T } from '#/ui/T'

/**
 * The home screen's top: today on a calendar leaf, the page's name, the day
 * of the week. `beside` goes with the eye.
 */
export function HomeHeader({
  title = 'Tableau de bord',
  beside,
}: {
  title?: string
  beside?: ReactNode
}) {
  const theme = useTheme()
  const day = currentDay()
  return (
    <PageHeader
      title={title}
      beside={beside}
      subtitle={weekday(day)}
      picture={
        <View
          accessible
          accessibilityLabel={longDay(day)}
          style={{
            width: 66,
            borderRadius: 22,
            backgroundColor: theme.card,
            boxShadow: theme.shadow,
            overflow: 'hidden',
            alignItems: 'center',
          }}
        >
          <View
            style={{
              alignSelf: 'stretch',
              alignItems: 'center',
              paddingVertical: 4,
              backgroundColor: theme.primary,
            }}
          >
            <T size={13} weight={700} color={theme.onPrimary}>
              {shortMonth(day).toUpperCase()}
            </T>
          </View>
          <T size={26} weight={700} style={{ paddingVertical: 8 }}>
            {dayNumber(day)}
          </T>
        </View>
      }
    />
  )
}
