import {
  ALWAYS_ON,
  isSubject,
  kindGlyph,
  SUBJECTS,
} from '@capi/shared/notification-subjects'
import { FAMILY_WORDS, kindValue, kindWords } from '@capi/shared/notifications'
import type { NotificationFamily } from '@capi/shared/notifications'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useMemo } from 'react'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { notificationSettingsQuery } from '#/notifications/queries'
import { useSubjects } from '#/notifications/use-subjects'
import { SettingsSection } from '#/settings/SettingsRows'
import { Card } from '#/ui/Card'
import { glyphIcon } from '#/ui/Glyph'
import { LoadError } from '#/ui/LoadError'
import { SetRow } from '#/ui/SetRow'
import { SettingTile } from '#/ui/SettingTile'
import { TileSwitchRow } from '#/ui/TileSwitchRow'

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
  return (
    <Card style={CARD}>
      <TileSwitchRow
        glyph={SUBJECTS[family].glyph}
        color={theme.primary}
        title={locked ? ALWAYS_ON : FAMILY_WORDS[family].label}
        value={on}
        disabled={locked}
        onChange={onChange}
      />
    </Card>
  )
}

function Subject({ family }: { family: NotificationFamily }) {
  const theme = useTheme()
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
                    <SetRow
                      key={setting.kind}
                      tile={
                        <SettingTile
                          glyph={kindGlyph(setting.kind)}
                          color={theme.primary}
                        />
                      }
                      title={words.short ?? words.title}
                      value={kindValue(setting, words)}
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
 * switch, then a line each saying when it comes, « Non » while off; a tap
 * opens its half panel, where its own switch is.
 */
export default function SubjectPage() {
  const { subject } = useLocalSearchParams<{ subject: string }>()
  if (!isSubject(subject)) return <Redirect href="/settings/notifications" />
  return <Subject family={subject} />
}
