import {
  Input,
  OptionRow,
  SegmentedControl,
  SegmentedControlItem,
  Sheet,
  SheetContent,
  SheetTitle,
  Switch,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  LockIcon,
  MailIcon,
  MinusIcon,
  PlusIcon,
  SmartphoneIcon,
} from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import type {
  NotificationKindSettingDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { SettingsIcon } from '#/components/settings/SettingsList'
import {
  DAY_LETTERS,
  DAY_NAMES,
  dayOfMonthLabel,
  FAMILIES,
  kindCopy,
  LAST_DAY_OF_MONTH,
  minuteOf,
  timeValue,
} from './kinds'
import { KindOptions } from './KindOptions'
import { NotificationPreview } from './NotificationPreview'

type Channel = NotificationKindSettingDto['channel']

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
  const [time, setTime] = useState(
    setting.remindAtMinute === null ? '' : timeValue(setting.remindAtMinute),
  )
  if (!copy) return null

  return (
    <div className="flex flex-col gap-5 px-4 pt-6 pb-5">
      {/* One line for the name (the owner, 2026-12-07): the icon and the
          switch have their own row, the name takes the whole width under
          the ✕, and a long one shrinks to fit instead of wrapping. */}
      <div className="@container mt-4 flex min-h-11 items-center">
        <SheetTitle className="font-heading min-w-0 flex-1 truncate text-[min(1rem,7.4cqi)] leading-tight font-semibold">
          {copy.title}
        </SheetTitle>
      </div>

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
        {/* Three rows, one under the other, like every list of choices
            (#899, the owner's ask after « A · Icônes seules »): an icon,
            one word, the chosen row in solid primary with its check. */}
        <div
          role="radiogroup"
          aria-label="Où"
          className="glass-card rounded-card space-y-1 py-1.5"
        >
          {CHANNELS.map(({ value, label, icons }) => (
            <OptionRow
              key={value}
              selected={setting.channel === value}
              disabled={value === 'push' && setting.locked}
              leading={
                <span
                  aria-hidden
                  className="flex w-12 shrink-0 items-center justify-center gap-1 [&_svg]:size-5"
                >
                  {icons}
                </span>
              }
              label={label}
              onClick={() => {
                if (setting.channel !== value) onChange({ channel: value })
              }}
            />
          ))}
        </div>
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
                aria-label={count === 1 ? '1 opération' : `${count} opérations`}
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
  )
}

/** « Relevé à importer »'s delays and « Opérations à revoir »'s thresholds (#724). */
/** « Où »'s three rows (#899): the icon says it, the word confirms it. */
const CHANNELS: readonly {
  value: Channel
  label: string
  icons: ReactNode
}[] = [
  { value: 'push', label: 'Téléphone', icons: <SmartphoneIcon /> },
  { value: 'email', label: 'Email', icons: <MailIcon /> },
  {
    value: 'both',
    label: 'Les deux',
    icons: (
      <>
        <SmartphoneIcon />
        <MailIcon />
      </>
    ),
  },
]

const STALE_AFTER_DAYS = [7, 14, 30] as const
const MIN_COUNTS = [1, 10] as const

/** A weekly reminder's days, at least one. */
function DayPicker({
  setting,
  onChange,
}: {
  setting: NotificationKindSettingDto
  onChange: (next: Partial<UpdateNotificationKindDto>) => void
}) {
  return (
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
            onClick={() => onChange({ remindDays: setting.remindDays! ^ bit })}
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
