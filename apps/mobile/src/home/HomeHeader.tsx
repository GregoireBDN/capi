import { currentDay } from '@capi/shared/calendar'
import { View } from 'react-native'
import { dayNumber, longDay, shortMonth, weekday } from '#/lib/days'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { AskCapiKey } from '#/search/AskField'
import { T } from '#/ui/T'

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
      search={false}
      field={<AskCapiKey small />}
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
