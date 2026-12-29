import { Skeleton } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  LaptopIcon,
  ListIcon,
  MoonIcon,
  SmartphoneIcon,
  TabletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import type {
  NotificationKindSettingDto,
  NotificationPreferencesDto,
  NotificationSettingsDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import {
  PushSettings,
  SettingsGroup,
  SettingsIcon,
  SettingsSwitchDetailRow,
} from '#/components/settings'
import { readPushState, turnPushOff } from '#/lib/pwa/push'
import { useModules } from '#/lib/modules'
import { hourLabel, isKindShown, kindLine } from '@capi/shared/notifications'
import type { NotificationFamily } from '@capi/shared/notifications'
import { FAMILIES, KINDS, kindCopy } from './kinds'
import { NotificationSheet } from './NotificationSheet'
import { PreferenceSheet } from './PreferenceSheet'
import type { PreferenceSheetKind } from './PreferenceSheet'
import {
  nativeDevicesQuery,
  notificationDevicesQuery,
  notificationKeys,
  notificationSettingsQuery,
  removeDevice,
  removeNativeDevice,
  updateKind,
  updatePreferences,
} from './queries'

const SAVE_ERROR = 'Pas enregistré, réessayez'

/**
 * Réglages › Notifications (#722, « A · Liste + feuille »): this device and
 * the test, the devices, « Ne pas déranger » and « Résumé du jour », then
 * every notification by family, a switch each; a tap on the name opens its
 * sheet (channel, a reminder's time and days, a preview). Security stays on.
 * Every change is saved at once.
 */
export function NotificationsPage() {
  const queryClient = useQueryClient()
  const settings = useQuery(notificationSettingsQuery)
  const [open, setOpen] = useState<string | null>(null)
  const [preference, setPreference] = useState<PreferenceSheetKind | null>(null)

  const saveKind = useMutation({
    mutationFn: updateKind,
    onMutate: (body) => {
      queryClient.setQueryData<NotificationSettingsDto>(
        notificationKeys.settings,
        (current) =>
          current && {
            ...current,
            kinds: current.kinds.map((k) =>
              k.kind === body.kind ? { ...k, ...body } : k,
            ),
          },
      )
    },
    onError: async () => {
      toast.error(SAVE_ERROR)
      await queryClient.invalidateQueries({
        queryKey: notificationKeys.settings,
      })
    },
  })

  const savePreferences = useMutation({
    mutationFn: updatePreferences,
    onMutate: (body) => {
      queryClient.setQueryData<NotificationSettingsDto>(
        notificationKeys.settings,
        (current) => current && { ...current, ...body },
      )
    },
    onError: async () => {
      toast.error(SAVE_ERROR)
      await queryClient.invalidateQueries({
        queryKey: notificationKeys.settings,
      })
    },
  })

  const data = settings.data
  const change = (
    setting: NotificationKindSettingDto,
    next: Partial<UpdateNotificationKindDto>,
  ) =>
    saveKind.mutate({
      kind: setting.kind,
      enabled: setting.enabled,
      channel: setting.channel,
      ...next,
    })
  const preferences = (next: Partial<NotificationPreferencesDto>) =>
    data &&
    savePreferences.mutate({
      quietHoursEnabled: data.quietHoursEnabled,
      quietStartMinute: data.quietStartMinute,
      quietEndMinute: data.quietEndMinute,
      digestEnabled: data.digestEnabled,
      digestMinute: data.digestMinute,
      ...next,
    })

  const isOn = useModules()
  const families = data
    ? (Object.keys(FAMILIES) as NotificationFamily[])
        .map((family) => ({
          family,
          kinds: data.kinds.filter(
            (k) =>
              k.family === family &&
              kindCopy(k.kind) !== undefined &&
              // Never a kind of a switched-off module (#982).
              isKindShown(k.kind, isOn),
          ),
        }))
        .filter(({ kinds }) => kinds.length > 0)
    : []
  const opened = data?.kinds.find((k) => k.kind === open) ?? null

  return (
    <div className="space-y-5">
      <PushSettings
        onChange={() =>
          void queryClient.invalidateQueries({
            queryKey: notificationKeys.devices,
          })
        }
      />
      <Devices />

      {!data ? (
        <Skeleton className="rounded-card h-28" />
      ) : (
        <>
          <SettingsGroup label="Ne pas déranger et résumé">
            <SettingsSwitchDetailRow
              icon={MoonIcon}
              tone="info"
              title="Ne pas déranger"
              state={`${hourLabel(data.quietStartMinute)} – ${hourLabel(data.quietEndMinute)}`}
              checked={data.quietHoursEnabled}
              onCheckedChange={(quietHoursEnabled) =>
                preferences({ quietHoursEnabled })
              }
              onOpen={() => setPreference('quiet')}
            />
            <SettingsSwitchDetailRow
              icon={ListIcon}
              tone="primary"
              title="Résumé du jour"
              state={hourLabel(data.digestMinute)}
              checked={data.digestEnabled}
              onCheckedChange={(digestEnabled) =>
                preferences({ digestEnabled })
              }
              onOpen={() => setPreference('digest')}
            />
          </SettingsGroup>

          {families.map(({ family, kinds }) => (
            <section key={family} aria-labelledby={`famille-${family}`}>
              <h2
                id={`famille-${family}`}
                className="text-muted-foreground mx-3 mb-1.5 text-xs font-semibold"
              >
                {FAMILIES[family].label}
              </h2>
              <SettingsGroup>
                {kinds.map((setting) => {
                  const copy = KINDS[setting.kind]
                  return (
                    <SettingsSwitchDetailRow
                      key={setting.kind}
                      icon={copy.icon}
                      tone={FAMILIES[family].tone}
                      title={copy.title}
                      state={kindLine(setting, copy)}
                      checked={setting.enabled}
                      disabled={setting.locked}
                      onCheckedChange={(enabled) =>
                        change(setting, { enabled })
                      }
                      onOpen={() => setOpen(setting.kind)}
                    />
                  )
                })}
              </SettingsGroup>
            </section>
          ))}

          <NotificationSheet
            setting={opened}
            onChange={(next) => opened && change(opened, next)}
            onClose={() => setOpen(null)}
          />
          <PreferenceSheet
            kind={preference}
            preferences={data}
            onChange={preferences}
            onClose={() => setPreference(null)}
          />
        </>
      )}
    </div>
  )
}

function deviceIcon(name: string): LucideIcon {
  if (name === 'iPhone' || name === 'Android') return SmartphoneIcon
  if (name === 'iPad') return TabletIcon
  return LaptopIcon
}

interface Device {
  key: string
  name: string
  /** Under the name: this browser, or the installed app. */
  line?: string
  here: boolean
  remove: () => Promise<unknown>
}

/**
 * The devices that receive the notifications, each with « Retirer »: the
 * browsers (Web Push) and the phones of the installed app (#1352).
 */
function Devices() {
  const queryClient = useQueryClient()
  const browsers = useQuery(notificationDevicesQuery)
  const phones = useQuery(nativeDevicesQuery)
  const [here, setHere] = useState<string | null>(null)
  useEffect(() => {
    void readPushState().then(({ endpoint }) => setHere(endpoint))
  }, [browsers.data])

  const devices: Device[] = [
    ...(phones.data ?? []).map((phone) => ({
      key: phone.id,
      name: phone.deviceName,
      line: 'App Capi',
      here: false,
      remove: () => removeNativeDevice(phone.id),
    })),
    ...(browsers.data ?? []).map((browser) => ({
      key: browser.id,
      name: browser.deviceName,
      ...(browser.endpoint === here ? { line: 'Cet appareil' } : {}),
      here: browser.endpoint === here,
      remove: async () => {
        if (browser.endpoint === here) await turnPushOff()
        await removeDevice(browser.id)
      },
    })),
  ]

  const remove = useMutation({
    mutationFn: (device: Device) => device.remove(),
    onSuccess: async (_, device) => {
      toast.success(`Appareil retiré · ${device.name}`)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: notificationKeys.devices }),
        queryClient.invalidateQueries({ queryKey: notificationKeys.phones }),
      ])
      if (device.here) window.location.reload()
    },
    onError: () => toast.error('Pas retiré, réessayez'),
  })

  if (devices.length === 0) return null
  return (
    <SettingsGroup label="Appareils">
      {devices.map((device) => (
        <li
          key={device.key}
          className="flex min-h-14 items-center gap-3 px-3 py-2 text-sm"
        >
          <SettingsIcon icon={deviceIcon(device.name)} tone="primary" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{device.name}</span>
            {device.line && (
              <span className="text-muted-foreground block text-xs">
                {device.line}
              </span>
            )}
          </span>
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => remove.mutate(device)}
            aria-label={`Retirer ${device.name}`}
            className="text-destructive touch-hitbox focus-visible:ring-ring/50 rounded-md px-2 py-1 font-medium outline-none focus-visible:ring-[3px] disabled:opacity-60"
          >
            Retirer
          </button>
        </li>
      ))}
    </SettingsGroup>
  )
}
