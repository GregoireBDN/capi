import {
  ALWAYS_ON,
  isSubjectOn,
  OPEN_WORD,
  SUBJECTS,
} from '@capi/shared/notification-subjects'
import { FAMILY_WORDS, kindLine, kindWords } from '@capi/shared/notifications'
import type { NotificationFamily } from '@capi/shared/notifications'
import { Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { NotificationSettingsDto } from '#/api/types.gen'
import { SettingsGroup, SettingsSwitchDetailRow } from '#/components/settings'
import { useModules } from '#/lib/modules'
import { NotificationSheet } from './NotificationSheet'
import { notificationSettingsQuery } from './queries'
import { subjectKinds } from './subject-kinds'
import { SubjectSwitch } from './SubjectSwitch'
import { useNotificationChanges } from './use-notification-changes'

/**
 * One subject's notifications (#1645): the subject's switch, then a switch
 * each; a tap on a name opens its sheet (where it goes, a reminder's time
 * and days, its own options, how it looks). Saved at once.
 */
export function NotificationSubjectPage({
  family,
}: {
  family: NotificationFamily
}) {
  const { data } = useQuery(notificationSettingsQuery)
  if (!data) return <Skeleton className="rounded-card h-28" />
  return <Subject settings={data} family={family} />
}

function Subject({
  settings,
  family,
}: {
  settings: NotificationSettingsDto
  family: NotificationFamily
}) {
  const kinds = subjectKinds(settings, family, useModules())
  const [open, setOpen] = useState<string | null>(null)
  const { changeKind, switchFamily, switching } = useNotificationChanges()
  const opened = kinds.find((k) => k.kind === open) ?? null
  const locked = family === 'security'
  return (
    <div className="space-y-4">
      <SubjectSwitch
        label={locked ? ALWAYS_ON : FAMILY_WORDS[family].label}
        glyph={SUBJECTS[family].glyph}
        checked={switching?.enabled ?? isSubjectOn(kinds)}
        locked={locked}
        onChange={(enabled) => switchFamily({ family, enabled })}
      />
      <SettingsGroup title="En détail">
        {kinds.map((setting) => {
          const words = kindWords(setting.kind)
          return (
            words && (
              <SettingsSwitchDetailRow
                key={setting.kind}
                title={words.title}
                checked={setting.enabled}
                disabled={setting.locked}
                onCheckedChange={(enabled) => changeKind(setting, { enabled })}
                open={kindLine(setting, words) || OPEN_WORD}
                onOpen={() => setOpen(setting.kind)}
              />
            )
          )
        })}
      </SettingsGroup>
      <NotificationSheet
        setting={opened}
        onChange={(next) => opened && changeKind(opened, next)}
        onClose={() => setOpen(null)}
      />
    </div>
  )
}
