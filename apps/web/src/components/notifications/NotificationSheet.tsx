import {
  Input,
  SegmentedControl,
  SegmentedControlItem,
  Sheet,
  SheetContent,
  SheetTitle,
  Switch,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { LockIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type {
  NotificationKindSettingDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { SettingsIcon } from '#/components/settings/SettingsList'
import {
  DAY_LETTERS,
  DAY_NAMES,
  FAMILIES,
  kindCopy,
  minuteOf,
  timeValue,
} from './kinds'

type Channel = NotificationKindSettingDto['channel']

/**
 * One notification's sheet (#722): on or off, where it goes (Téléphone,
 * Email, Les deux), a reminder's time and days (« Noter ma journée »: only
 * if nothing was noted today, #723), and what it looks like on
 * the locked screen. Security: on, never on the phone alone. From the bottom
 * on a phone; every change is saved at once.
 */
export function NotificationSheet({
  setting,
  onChange,
  onClose,
}: {
  /** The notification shown; `null` when closed. */
  setting: NotificationKindSettingDto | null
  onChange: (next: Partial<UpdateNotificationKindDto>) => void
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  // Kept while the sheet animates out.
  const [shown, setShown] = useState(setting)
  useEffect(() => {
    if (setting) setShown(setting)
  }, [setting])

  return (
    <Sheet
      open={setting !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SheetContent side={isMobile ? 'bottom' : 'center'}>
        {shown && <Detail setting={shown} onChange={onChange} />}
      </SheetContent>
    </Sheet>
  )
}

function Label({ children }: { children: string }) {
  return (
    <h3 className="text-muted-foreground mx-1 mb-2 text-xs font-semibold">
      {children}
    </h3>
  )
}

function Detail({
  setting,
  onChange,
}: {
  setting: NotificationKindSettingDto
  onChange: (next: Partial<UpdateNotificationKindDto>) => void
}) {
  const copy = kindCopy(setting.kind)
  const family = FAMILIES[setting.family]
  const [time, setTime] = useState(
    setting.remindAtMinute === null ? '' : timeValue(setting.remindAtMinute),
  )
  if (!copy) return null

  return (
    <div className="flex flex-col gap-5 px-4 pt-6 pb-5">
      <div className="flex min-h-11 items-center gap-3 pr-12">
        <SettingsIcon icon={copy.icon} tone={family.tone} />
        <SheetTitle className="font-heading min-w-0 flex-1 text-base leading-tight font-semibold text-pretty">
          {copy.title}
        </SheetTitle>
        {setting.locked ? (
          <LockIcon
            aria-label="Toujours activée"
            className="text-muted-foreground size-5"
          />
        ) : (
          <Switch
            aria-label="Activée"
            checked={setting.enabled}
            onCheckedChange={(enabled) => onChange({ enabled })}
          />
        )}
      </div>

      <div>
        <Label>Où</Label>
        <SegmentedControl<Channel>
          aria-label="Où"
          fullWidth
          value={setting.channel}
          onValueChange={(channel) => onChange({ channel })}
        >
          <SegmentedControlItem value="push" disabled={setting.locked}>
            Téléphone
          </SegmentedControlItem>
          <SegmentedControlItem value="email">Email</SegmentedControlItem>
          <SegmentedControlItem value="both">Les deux</SegmentedControlItem>
        </SegmentedControl>
      </div>

      {setting.reminder && setting.remindDays !== null && (
        <div>
          <Label>Quand</Label>
          <Input
            type="time"
            aria-label="Heure"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            onBlur={() => {
              const minute = minuteOf(time)
              if (minute !== null && minute !== setting.remindAtMinute) {
                onChange({ remindAtMinute: minute })
              }
            }}
            className="h-14 text-center text-3xl font-semibold tabular-nums"
          />
          <div
            role="group"
            aria-label="Jours"
            className="mt-3 grid grid-cols-7 gap-1.5"
          >
            {DAY_LETTERS.map((letter, i) => {
              const bit = 1 << i
              const on = (setting.remindDays! & bit) !== 0
              // At least one day: the last one cannot be turned off.
              const last = on && setting.remindDays === bit
              return (
                <button
                  key={DAY_NAMES[i]}
                  type="button"
                  aria-label={DAY_NAMES[i]}
                  aria-pressed={on}
                  disabled={last}
                  onClick={() =>
                    onChange({ remindDays: setting.remindDays! ^ bit })
                  }
                  className={cn(
                    'focus-visible:ring-ring/50 mx-auto flex size-[44px] items-center justify-center rounded-full text-sm font-semibold outline-none focus-visible:ring-[3px]',
                    on
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-foreground',
                  )}
                >
                  <span className="cap-trim">{letter}</span>
                </button>
              )
            })}
          </div>
          {setting.onlyIfNothingNoted !== null && (
            <label className="glass-card rounded-card mt-3 flex min-h-11 items-center gap-3 py-2 pr-3 pl-4">
              <span className="min-w-0 flex-1 text-sm text-pretty">
                Seulement si je n’ai rien noté aujourd’hui
              </span>
              <Switch
                checked={setting.onlyIfNothingNoted}
                onCheckedChange={(onlyIfNothingNoted) =>
                  onChange({ onlyIfNothingNoted })
                }
              />
            </label>
          )}
        </div>
      )}

      <div>
        <Label>Aperçu</Label>
        <div className="glass-card rounded-card flex items-start gap-3 p-3 text-sm">
          <img
            src="/icons/icon-192.png"
            alt=""
            className="size-8 shrink-0 rounded-[8px]"
          />
          <div className="min-w-0">
            <p className="font-semibold">Capi</p>
            <p className="text-pretty">{copy.example}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
