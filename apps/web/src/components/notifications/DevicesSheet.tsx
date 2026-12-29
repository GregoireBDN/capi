import { Sheet, SheetBar, SheetContent, useIsMobile } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LaptopIcon, SmartphoneIcon, TabletIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SettingsGroup, SettingsIcon } from '#/components/settings'
import { readPushState, turnPushOff } from '#/lib/pwa/push'
import { toast } from '#/lib/toast'
import {
  nativeDevicesQuery,
  notificationDevicesQuery,
  notificationKeys,
  removeDevice,
  removeNativeDevice,
} from './queries'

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

/** The browsers (Web Push) and the phones of the installed app (#1352). */
function useDevices(): Device[] {
  const browsers = useQuery(notificationDevicesQuery)
  const phones = useQuery(nativeDevicesQuery)
  const [here, setHere] = useState<string | null>(null)
  useEffect(() => {
    void readPushState().then(({ endpoint }) => setHere(endpoint))
  }, [browsers.data])

  return [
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
}

/** How many there are, `undefined` until read. */
export function useDeviceCount(): number | undefined {
  const browsers = useQuery(notificationDevicesQuery).data
  const phones = useQuery(nativeDevicesQuery).data
  return browsers && phones && browsers.length + phones.length
}

/** The devices that receive the notifications, each with « Retirer ». */
export function DevicesSheet({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const devices = useDevices()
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

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <SheetContent side={isMobile ? 'bottom' : 'center'}>
        <SheetBar title="Appareils" />
        <div className="px-4 pt-2 pb-5">
          {devices.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Aucun appareil ne reçoit les notifications.
            </p>
          ) : (
            <SettingsGroup label="Appareils">
              {devices.map((device) => (
                <li
                  key={device.key}
                  className="flex min-h-14 items-center gap-3 px-3 py-2 text-sm"
                >
                  <SettingsIcon icon={deviceIcon(device.name)} tone="primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {device.name}
                    </span>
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
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
