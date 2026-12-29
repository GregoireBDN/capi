import { kindGlyph } from '@capi/shared/notification-subjects'
import { kindWords } from '@capi/shared/notifications'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { Clock, PencilLine } from 'lucide-react-native'
import { View } from 'react-native'
import type {
  NotificationKindSettingDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { useTheme } from '#/lib/theme'
import { ChannelChoice } from '#/notifications/ChannelChoice'
import { MonthDay, WeekDays } from '#/notifications/Days'
import { KindOptions, Label } from '#/notifications/Options'
import { changeKind, notificationSettingsQuery } from '#/notifications/queries'
import { TimeRow } from '#/notifications/TimeRow'
import { Card } from '#/ui/Card'
import { Sheet } from '#/ui/Sheet'
import { SwitchRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { TileSwitchRow } from '#/ui/TileSwitchRow'

const CARD = { paddingHorizontal: 16, paddingVertical: 4 } as const

/** A reminder's time, its days or its day of the month (#723, #724). */
function When({
  setting,
  color,
  onChange,
}: {
  setting: NotificationKindSettingDto
  color: string
  onChange: (next: Partial<UpdateNotificationKindDto>) => void
}) {
  if (!setting.reminder || setting.remindDays === null) return null
  return (
    <View style={{ gap: 6 }}>
      <Label>Quand</Label>
      <Card style={CARD}>
        <TimeRow
          icon={Clock}
          color={color}
          label="Heure"
          minute={setting.remindAtMinute ?? 0}
          onChange={(remindAtMinute) => onChange({ remindAtMinute })}
        />
        {setting.remindDayOfMonth === null ? (
          <WeekDays
            days={setting.remindDays}
            color={color}
            onChange={(remindDays) => onChange({ remindDays })}
          />
        ) : (
          <MonthDay
            day={setting.remindDayOfMonth}
            color={color}
            onChange={(remindDayOfMonth) => onChange({ remindDayOfMonth })}
          />
        )}
        {setting.onlyIfNothingNoted !== null && (
          <SwitchRow
            icon={PencilLine}
            color={color}
            label="Seulement si je n’ai rien noté"
            value={setting.onlyIfNothingNoted}
            onChange={(onlyIfNothingNoted) => onChange({ onlyIfNothingNoted })}
          />
        )}
      </Card>
    </View>
  )
}

/** What it looks like on the locked screen: never an amount. */
function Preview({ title, body }: { title: string; body: string }) {
  const theme = useTheme()
  return (
    <View style={{ gap: 6 }}>
      <Label>Aperçu</Label>
      <View
        accessible
        accessibilityLabel={`Aperçu : ${title}. ${body}`}
        style={{
          borderRadius: 22,
          padding: 14,
          gap: 2,
          backgroundColor: theme.track,
        }}
      >
        <T size={14} weight={600} color={theme.muted}>
          CAPI
        </T>
        <T size={17} weight={600}>
          {title}
        </T>
        <T size={16.5}>{body}</T>
      </View>
    </View>
  )
}

/**
 * Réglages › Notifications › one notification, a half panel (#722): on or
 * off, where it goes, a reminder's time and days, its own options, and what
 * it looks like on the locked screen. Security: on, never on the phone
 * alone. Every change is saved at once.
 */
export default function NotificationPanel() {
  const theme = useTheme()
  const { kind } = useLocalSearchParams<{ kind: string }>()
  const setting = useQuery(notificationSettingsQuery).data?.kinds.find(
    (each) => each.kind === kind,
  )
  const words = kindWords(kind)
  if (!setting || !words) return <Sheet>{null}</Sheet>
  const color = theme.primary
  const onChange = (next: Partial<UpdateNotificationKindDto>) =>
    void changeKind(setting, next)
  return (
    <Sheet>
      <PanelPage title={words.title} foot={40}>
        <Card style={{ paddingVertical: 4 }}>
          <TileSwitchRow
            glyph={kindGlyph(kind)}
            color={color}
            title={setting.locked ? 'Toujours activée' : 'Activée'}
            value={setting.enabled}
            disabled={setting.locked}
            onChange={(enabled) => onChange({ enabled })}
          />
        </Card>
        <View style={{ gap: 6 }}>
          <Label>Où</Label>
          <ChannelChoice
            value={setting.channel}
            // A security notification never goes to the phone alone.
            pushLocked={setting.locked}
            onChange={(channel) => onChange({ channel })}
          />
        </View>
        <When setting={setting} color={color} onChange={onChange} />
        <KindOptions setting={setting} onChange={onChange} />
        <Preview title={words.title} body={words.example} />
      </PanelPage>
    </Sheet>
  )
}
