import { isKindShown, kindWords } from '@capi/shared/notifications'
import type { NotificationFamily } from '@capi/shared/notifications'
import type {
  NotificationKindSettingDto,
  NotificationSettingsDto,
} from '#/api/types.gen'
import type { useModules } from '#/lib/modules'

/** A subject's notifications: never one of a switched-off module (#982). */
export const subjectKinds = (
  settings: NotificationSettingsDto,
  family: NotificationFamily,
  isOn: ReturnType<typeof useModules>,
): NotificationKindSettingDto[] =>
  settings.kinds.filter(
    (kind) =>
      kind.family === family &&
      kindWords(kind.kind) !== undefined &&
      isKindShown(kind.kind, isOn),
  )
