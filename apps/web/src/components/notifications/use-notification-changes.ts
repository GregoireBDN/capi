import { useMutation, useQueryClient } from '@tanstack/react-query'
import type {
  NotificationKindSettingDto,
  NotificationPreferencesDto,
  NotificationSettingsDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { toast } from '#/lib/toast'
import {
  notificationKeys,
  setChannel,
  switchFamily,
  updateKind,
  updatePreferences,
} from './queries'

const SAVE_ERROR = 'Pas enregistré, réessayez'

type Settings = NotificationSettingsDto

/**
 * The changes of Réglages › Notifications, each shown at once then saved; a
 * refusal says so and reads the truth again.
 */
export function useNotificationChanges() {
  const queryClient = useQueryClient()
  const show = (next: (current: Settings) => Settings) =>
    queryClient.setQueryData<Settings>(
      notificationKeys.settings,
      (current) => current && next(current),
    )
  const readAgain = () =>
    queryClient.invalidateQueries({ queryKey: notificationKeys.settings })
  const onError = async () => {
    toast.error(SAVE_ERROR)
    await readAgain()
  }

  const kind = useMutation({
    mutationFn: updateKind,
    onMutate: (body) =>
      show((current) => ({
        ...current,
        kinds: current.kinds.map((k) =>
          k.kind === body.kind ? { ...k, ...body } : k,
        ),
      })),
    onError,
  })
  const preferences = useMutation({
    mutationFn: updatePreferences,
    onMutate: (body) => show((current) => ({ ...current, ...body })),
    onError,
  })
  // The server says which notifications come back with their subject.
  const family = useMutation({
    mutationFn: switchFamily,
    onSuccess: (settings) => show(() => settings),
    onError,
  })
  const channel = useMutation({
    mutationFn: setChannel,
    onMutate: (body) =>
      show((current) => ({
        ...current,
        kinds: current.kinds.map((k) => (k.locked ? k : { ...k, ...body })),
      })),
    onError,
  })

  return {
    changeKind: (
      setting: NotificationKindSettingDto,
      next: Partial<UpdateNotificationKindDto>,
    ) =>
      kind.mutate({
        kind: setting.kind,
        enabled: setting.enabled,
        channel: setting.channel,
        ...next,
      }),
    changePreferences: (
      now: NotificationPreferencesDto,
      next: Partial<NotificationPreferencesDto>,
    ) =>
      preferences.mutate({
        quietHoursEnabled: now.quietHoursEnabled,
        quietStartMinute: now.quietStartMinute,
        quietEndMinute: now.quietEndMinute,
        digestEnabled: now.digestEnabled,
        digestMinute: now.digestMinute,
        ...next,
      }),
    switchFamily: family.mutate,
    /** The subject being switched, shown as asked until the answer. */
    switching: family.isPending ? family.variables : undefined,
    setChannel: channel.mutate,
  }
}
