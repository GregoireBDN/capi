import {
  SegmentedControl,
  SegmentedControlItem,
  Sheet,
  SheetBar,
  SheetContent,
  Switch,
  TimeWheel,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  CheckIcon,
  ChevronRightIcon,
  LockIcon,
  MinusIcon,
  PlusIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type {
  NotificationKindSettingDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { SettingsIcon } from '#/components/settings/SettingsList'
import {
  DAY_NAMES,
  dayOfMonthLabel,
  FAMILIES,
  kindCopy,
  LAST_DAY_OF_MONTH,
  repeatLabel,
} from './kinds'
import { ChannelChoice } from './ChannelChoice'
import { KindOptions } from './KindOptions'
import { NotificationPreview } from './NotificationPreview'

/**
 * One notification's sheet (#722): on or off, where it goes (Téléphone,
 * Email, Les deux), a reminder's time and days (« Noter ma journée »: only
 * if nothing was noted today, #723; a monthly one's day, « Relevé à
 * importer »'s delay, « Opérations à revoir »'s threshold, #724; a budget,
 * balance or subscription notice's threshold, delay, categories or
 * accounts, #725), and what
 * it looks like on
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
  // Kept here so the wheel does not jump back while the save is on its way.
  const [time, setTime] = useState(setting.remindAtMinute ?? 0)
  if (!copy) return null

  return (
    <>
      {/* The name beside the ✕ (#891), the icon and the switch on their own
          row under it. */}
      <SheetBar title={copy.title} />
      <div className="flex flex-col gap-5 px-4 pt-2 pb-5">
        <label className="glass-card rounded-card flex min-h-11 items-center gap-3 py-2 pr-3 pl-2">
          <SettingsIcon icon={copy.icon} tone={family.tone} />
          <span className="min-w-0 flex-1 text-sm">
            {setting.locked ? 'Toujours activée' : 'Activée'}
          </span>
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
        </label>

        <div>
          <Label>Où</Label>
          <ChannelChoice
            value={setting.channel}
            pushLocked={setting.locked}
            onChange={(channel) => onChange({ channel })}
          />
        </div>

        {setting.reminder && setting.remindDays !== null && (
          <div>
            <Label>Quand</Label>
            <TimeWheel
              label="Heure"
              value={time}
              onChange={(minute) => {
                setTime(minute)
                onChange({ remindAtMinute: minute })
              }}
            />
            {setting.remindDayOfMonth === null ? (
              <DayPicker setting={setting} onChange={onChange} />
            ) : (
              <DayOfMonth
                day={setting.remindDayOfMonth}
                onChange={(remindDayOfMonth) => onChange({ remindDayOfMonth })}
              />
            )}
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

        {setting.staleAfterDays !== null && (
          <div>
            <Label>Quand le dernier relevé a plus de</Label>
            <SegmentedControl<string>
              aria-label="Délai"
              fullWidth
              unit="jours"
              value={String(setting.staleAfterDays)}
              onValueChange={(value) =>
                onChange({
                  staleAfterDays: STALE_AFTER_DAYS.find(
                    (days) => String(days) === value,
                  ),
                })
              }
            >
              {STALE_AFTER_DAYS.map((days) => (
                <SegmentedControlItem
                  key={days}
                  value={String(days)}
                  aria-label={`${days} jours`}
                  figure
                >
                  {days}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
        )}

        {setting.minCount !== null && (
          <div>
            <Label>À partir de</Label>
            <SegmentedControl<string>
              aria-label="À partir de"
              fullWidth
              unit="opérations"
              value={String(setting.minCount)}
              onValueChange={(value) =>
                onChange({
                  minCount: MIN_COUNTS.find((count) => String(count) === value),
                })
              }
            >
              {MIN_COUNTS.map((count) => (
                <SegmentedControlItem
                  key={count}
                  value={String(count)}
                  aria-label={
                    count === 1 ? '1 opération' : `${count} opérations`
                  }
                  figure
                >
                  {count}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
        )}

        <KindOptions setting={setting} onChange={onChange} />

        <div>
          <Label>Aperçu</Label>
          <NotificationPreview title={copy.title} body={copy.example} />
        </div>
      </div>
    </>
  )
}

/** « Relevé à importer »'s delays and « Opérations à revoir »'s thresholds (#724). */
const STALE_AFTER_DAYS = [7, 14, 30] as const
const MIN_COUNTS = [1, 10] as const

/**
 * A weekly reminder's days, at least one (#908, the owner's « B · Comme le
 * Réveil »): one row « Répéter · En semaine › » that opens, under it, the
 * seven days with a check, like the iPhone's Réveil. Nothing crowds at
 * 320px and the row reads in one word.
 */
function DayPicker({
  setting,
  onChange,
}: {
  setting: NotificationKindSettingDto
  onChange: (next: Partial<UpdateNotificationKindDto>) => void
}) {
  const [open, setOpen] = useState(false)
  const days = setting.remindDays!
  return (
    <div className="glass-card rounded-card mt-3 py-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="reminder-days"
        onClick={() => setOpen(!open)}
        className="focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 rounded-[inherit] pr-3 pl-4 text-left outline-none focus-visible:ring-[3px]"
      >
        <span className="flex-1 text-sm">Répéter</span>
        <span className="text-muted-foreground truncate text-sm">
          {repeatLabel(days)}
        </span>
        <ChevronRightIcon
          aria-hidden
          className={cn(
            'text-muted-foreground size-5 shrink-0 transition-transform duration-200',
            open && 'rotate-90',
          )}
        />
      </button>
      {open && (
        <div id="reminder-days" role="group" aria-label="Jours">
          {DAY_NAMES.map((name, i) => {
            const bit = 1 << i
            const on = (days & bit) !== 0
            // At least one day: the last one cannot be turned off.
            const last = on && days === bit
            return (
              <button
                key={name}
                type="button"
                aria-label={name}
                aria-pressed={on}
                disabled={last}
                onClick={() => onChange({ remindDays: days ^ bit })}
                className="focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 pr-3 pl-4 text-left text-sm outline-none focus-visible:ring-[3px]"
              >
                <span className="flex-1 first-letter:uppercase">{name}</span>
                {on && (
                  <CheckIcon aria-hidden className="text-primary size-5" />
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** A monthly reminder's day, 1 to 28 (#724): − « le 3 du mois » +. */
function DayOfMonth({
  day,
  onChange,
}: {
  day: number
  onChange: (day: number) => void
}) {
  const step = (by: number) => onChange(day + by)
  const button =
    'focus-visible:ring-ring/50 bg-muted text-foreground flex size-[44px] shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] disabled:opacity-40'
  return (
    <div className="glass-card rounded-card mt-3 flex items-center gap-2 p-1.5">
      <button
        type="button"
        aria-label="Jour précédent"
        disabled={day <= 1}
        onClick={() => step(-1)}
        className={button}
      >
        <MinusIcon className="size-5" />
      </button>
      <span
        aria-live="polite"
        className="min-w-0 flex-1 text-center text-base font-semibold"
      >
        {dayOfMonthLabel(day).replace(/^l/, 'L')}
      </span>
      <button
        type="button"
        aria-label="Jour suivant"
        disabled={day >= LAST_DAY_OF_MONTH}
        onClick={() => step(1)}
        className={button}
      >
        <PlusIcon className="size-5" />
      </button>
    </div>
  )
}
