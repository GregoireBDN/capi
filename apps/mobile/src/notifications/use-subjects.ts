import { isSubjectOn } from '@capi/shared/notification-subjects'
import { isKindShown, kindWords } from '@capi/shared/notifications'
import type { NotificationFamily } from '@capi/shared/notifications'
import { useState } from 'react'
import type {
  NotificationSettingsDto,
  SwitchNotificationFamilyDto,
} from '#/api/types.gen'
import { useModules } from '#/lib/queries'
import { KIND_ICONS } from './icons'
import { switchFamily } from './queries'

/** The subjects of Réglages › Notifications (#1645): what is in each, its switch. */
export function useSubjects(settings: NotificationSettingsDto | undefined) {
  const isOn = useModules()
  // Shown as asked until the server answers.
  const [asked, setAsked] = useState<SwitchNotificationFamilyDto | null>(null)
  const kindsOf = (family: NotificationFamily) =>
    (settings?.kinds ?? []).filter(
      (each) =>
        each.family === family &&
        kindWords(each.kind) !== undefined &&
        Object.hasOwn(KIND_ICONS, each.kind) &&
        // Never a kind of a switched-off module (#982).
        isKindShown(each.kind, isOn),
    )
  return {
    kindsOf,
    isSubjectOn: (family: NotificationFamily) =>
      asked?.family === family ? asked.enabled : isSubjectOn(kindsOf(family)),
    switchSubject: async (family: NotificationFamily, enabled: boolean) => {
      const next = { family, enabled }
      setAsked(next)
      await switchFamily(next)
      setAsked((now) => (now === next ? null : now))
    },
  }
}
