import {
  ALWAYS_ON,
  isSubject,
  OPEN_WORD,
  SUBJECTS,
} from '@capi/shared/notification-subjects'
import { FAMILY_WORDS, kindLine, kindWords } from '@capi/shared/notifications'
import type { NotificationFamily } from '@capi/shared/notifications'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useMemo } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { changeKind, notificationSettingsQuery } from '#/notifications/queries'
import { useSubjects } from '#/notifications/use-subjects'
import { SettingsSection } from '#/settings/SettingsRows'
import { Card } from '#/ui/Card'
import { glyphIcon } from '#/ui/Glyph'
import { LoadError } from '#/ui/LoadError'
import { SettingTile } from '#/ui/SettingTile'
import { SwitchDetailRow } from '#/ui/SwitchDetailRow'
import { T } from '#/ui/T'
import { Toggle } from '#/ui/Toggle'

const CARD = { paddingVertical: 4 } as const

/** The whole subject, on top of its page; security is shown locked. */
function SubjectSwitch({
  family,
  on,
  onChange,
}: {
  family: NotificationFamily
  on: boolean
  onChange: (on: boolean) => void
}) {
  const theme = useTheme()
  const locked = family === 'security'
  const label = locked ? ALWAYS_ON : FAMILY_WORDS[family].label
  return (
    <Card style={CARD}>
      <View
        style={{
          minHeight: 56,
          gap: 13,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <SettingTile glyph={SUBJECTS[family].glyph} color={theme.primary} />
        <T weight={500} style={{ flex: 1 }}>
          {label}
        </T>
        <Toggle
          label={label}
          value={on}
          disabled={locked}
          onChange={onChange}
        />
      </View>
    </Card>
  )
}

function Subject({ family }: { family: NotificationFamily }) {
  const settings = useQuery(notificationSettingsQuery)
  const { kindsOf, isSubjectOn, switchSubject } = useSubjects(settings.data)
  // One component a subject: a new one at each render would draw it again.
  const icon = useMemo(() => glyphIcon(SUBJECTS[family].glyph), [family])
  return (
    <Screen>
      <PageHeader
        title={FAMILY_WORDS[family].label}
        icon={icon}
        back={{ label: 'Notifications', href: '/settings/notifications' }}
      />
      {settings.data ? (
        <>
          <SubjectSwitch
            family={family}
            on={isSubjectOn(family)}
            onChange={(on) => void switchSubject(family, on)}
          />
          <SettingsSection title="En détail">
            <Card style={CARD}>
              {kindsOf(family).map((setting) => {
                const words = kindWords(setting.kind)
                return (
                  words && (
                    <SwitchDetailRow
                      key={setting.kind}
                      title={words.title}
                      on={setting.enabled}
                      locked={setting.locked}
                      onSwitch={(enabled) =>
                        void changeKind(setting, { enabled })
                      }
                      open={kindLine(setting, words) || OPEN_WORD}
                      onOpen={() =>
                        router.push(`/notification?kind=${setting.kind}`)
                      }
                    />
                  )
                )
              })}
            </Card>
          </SettingsSection>
        </>
      ) : (
        settings.isError && (
          <LoadError
            error={settings.error}
            busy={settings.isFetching}
            onRetry={() => void settings.refetch()}
          />
        )
      )}
    </Screen>
  )
}

/**
 * One subject's notifications (#1645), the web page's own: the subject's
 * switch, then a switch each; a tap on a name opens its half panel.
 */
export default function SubjectPage() {
  const { subject } = useLocalSearchParams<{ subject: string }>()
  if (!isSubject(subject)) return <Redirect href="/settings/notifications" />
  return <Subject family={subject} />
}
