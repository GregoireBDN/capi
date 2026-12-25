import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { ListChecks, Moon, Sunrise } from 'lucide-react-native'
import { PanelPage } from '#/budget/PanelPage'
import { useTheme } from '#/lib/theme'
import {
  changePreferences,
  notificationSettingsQuery,
} from '#/notifications/queries'
import { TimeRow } from '#/notifications/TimeRow'
import { Card } from '#/ui/Card'
import { Sheet } from '#/ui/Sheet'

/**
 * Réglages › Notifications › « Ne pas déranger » (`?on=quiet`: from when to
 * when, never the same time twice) or « Résumé du jour » (`?on=digest`: at
 * what time), a half panel. Saved as the wheel stops.
 */
export default function TimesPanel() {
  const theme = useTheme()
  const { on } = useLocalSearchParams<{ on?: string }>()
  const data = useQuery(notificationSettingsQuery).data
  if (!data) return <Sheet>{null}</Sheet>
  const digest = on === 'digest'
  return (
    <Sheet>
      <PanelPage
        title={digest ? 'Résumé du jour' : 'Ne pas déranger'}
        foot={40}
      >
        <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
          {digest ? (
            <TimeRow
              icon={ListChecks}
              color={theme.primary}
              label="À"
              minute={data.digestMinute}
              onChange={(digestMinute) =>
                void changePreferences(data, { digestMinute })
              }
            />
          ) : (
            <>
              <TimeRow
                icon={Moon}
                color={theme.chart1}
                label="De"
                minute={data.quietStartMinute}
                refuse={data.quietEndMinute}
                onChange={(quietStartMinute) =>
                  void changePreferences(data, { quietStartMinute })
                }
              />
              <TimeRow
                icon={Sunrise}
                color={theme.chart1}
                label="À"
                minute={data.quietEndMinute}
                refuse={data.quietStartMinute}
                onChange={(quietEndMinute) =>
                  void changePreferences(data, { quietEndMinute })
                }
              />
            </>
          )}
        </Card>
      </PanelPage>
    </Sheet>
  )
}
