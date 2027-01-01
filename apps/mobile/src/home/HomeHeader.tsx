import { currentDay } from '@capi/shared/calendar'
import { PAGE_TILE_CORNER } from '@capi/shared/page-tile'
import { View } from 'react-native'
import { dayNumber, longDay, shortMonth, weekday } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { T } from '#/ui/T'

/** The calendar leaf's width; its corners are the page tiles'. */
const LEAF = 66

/**
 * The home screen's top: today on a calendar leaf, the page's name, the day
 * of the week.
 */
export function HomeHeader() {
  const theme = useTheme()
  const day = currentDay()
  return (
    <PageHeader
      title="Tableau de bord"
      subtitle={weekday(day)}
      picture={
        <View
          accessible
          accessibilityLabel={longDay(day)}
          style={{
            width: LEAF,
            borderRadius: LEAF * PAGE_TILE_CORNER,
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
