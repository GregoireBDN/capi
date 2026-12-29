import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { Clock, ListChecks, Moon, Sunrise, Sunset } from 'lucide-react-native'
import { PanelPage } from '#/ui/PanelPage'
import { useTheme } from '#/lib/theme'
import {
  changePreferences,
  notificationSettingsQuery,
} from '#/notifications/queries'
import { TimeRow } from '#/notifications/TimeRow'
import { Card } from '#/ui/Card'
import { SwitchRow } from '#/ui/SettingRow'
import { Sheet } from '#/ui/Sheet'

const CARD = { paddingHorizontal: 16, paddingVertical: 4 } as const

/**
 * Réglages › Notifications › « Ne pas déranger » (`?on=quiet`: from when to
 * when, never the same time twice) or « Résumé du jour » (`?on=digest`: at
 * what time), a half panel: on or off (#1645), then its times. Saved as the wheel stops.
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
        <Card style={CARD}>
          <SwitchRow
            icon={digest ? ListChecks : Moon}
            color={theme.chart7}
            label="Activé"
            value={digest ? data.digestEnabled : data.quietHoursEnabled}
            onChange={(enabled) =>
              void changePreferences(
                data,
                digest
                  ? { digestEnabled: enabled }
                  : { quietHoursEnabled: enabled },
              )
            }
          />
        </Card>
        <Card style={CARD}>
          {digest ? (
            <TimeRow
              icon={Clock}
              color={theme.chart7}
              label="À"
              minute={data.digestMinute}
              onChange={(digestMinute) =>
                void changePreferences(data, { digestMinute })
              }
            />
          ) : (
            <>
              <TimeRow
                icon={Sunset}
                color={theme.chart7}
                label="De"
                minute={data.quietStartMinute}
                refuse={data.quietEndMinute}
                onChange={(quietStartMinute) =>
                  void changePreferences(data, { quietStartMinute })
                }
              />
              <TimeRow
                icon={Sunrise}
                color={theme.chart7}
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
