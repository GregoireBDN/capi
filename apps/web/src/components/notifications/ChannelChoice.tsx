import { CHANNEL_WORDS } from '@capi/shared/notifications'
import { cn } from '@capi/ui/lib/utils'
import { MailIcon, SmartphoneIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import type { NotificationKindSettingDto } from '#/api/types.gen'

type Channel = NotificationKindSettingDto['channel']

/** Phone with a small envelope on its corner: one glyph, one footprint. */
function BothGlyph() {
  return (
    <span className="relative inline-flex size-[22px]">
      <SmartphoneIcon className="size-full" />
      <span className="absolute -right-[7px] -bottom-[2px] flex size-[14px] items-center justify-center rounded-[3px] bg-(--tile)">
        <MailIcon className="size-[13px]" />
      </span>
    </span>
  )
}

const CHANNELS: readonly { value: Channel; label: string; icon: ReactNode }[] =
  [
    {
      value: 'push',
      label: CHANNEL_WORDS.push,
      icon: <SmartphoneIcon className="size-[22px]" />,
    },
    {
      value: 'email',
      label: CHANNEL_WORDS.email,
      icon: <MailIcon className="size-[22px]" />,
    },
    { value: 'both', label: CHANNEL_WORDS.both, icon: <BothGlyph /> },
  ]

/**
 * « Où » in a notification's sheet (#899, the owner's « B · Lignes et
 * bouton rond »): three rows in a card, one under the other, each a tile
 * of the same size with its icon, one word and a round radio on the right.
 * The chosen row's tile turns solid primary. The arrow keys move and
 * choose, like any radio group.
 */
export function ChannelChoice({
  value,
  pushLocked,
  onChange,
}: {
  /** `null`: not all the same way (« Recevoir par », #1645). */
  value: Channel | null
  /** A security notification always reaches the phone: « Téléphone » alone is off. */
  pushLocked: boolean
  onChange: (channel: Channel) => void
}) {
  const enabled = CHANNELS.filter((c) => !(c.value === 'push' && pushLocked))
  const move = (from: Channel, step: number) => {
    const at = enabled.findIndex((c) => c.value === from)
    const next = enabled[(at + step + enabled.length) % enabled.length]
    onChange(next.value)
    document.getElementById(`channel-${next.value}`)?.focus()
  }
  return (
    <div
      role="radiogroup"
      aria-label="Où"
      className="card-surface rounded-card p-1.5"
    >
      {CHANNELS.map(({ value: option, label, icon }) => {
        const on = value === option
        const disabled = option === 'push' && pushLocked
        return (
          <button
            key={option}
            id={`channel-${option}`}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            tabIndex={on || (value === null && option === 'push') ? 0 : -1}
            onClick={() => {
              if (!on) onChange(option)
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
                event.preventDefault()
                move(option, 1)
              } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
                event.preventDefault()
                move(option, -1)
              }
            }}
            className={cn(
              'flex min-h-[60px] w-full items-center gap-3 rounded-xl px-2.5 text-left',
              'transition-colors outline-none',
              'hover:bg-muted/50 focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:ring-inset',
              'disabled:pointer-events-none disabled:opacity-50',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'flex size-[42px] shrink-0 items-center justify-center rounded-[10px] transition-colors',
                // A solid tile (`--tile`), so the envelope's corner on
                // « Les deux » can hide the phone under it
                'bg-(--tile)',
                on
                  ? 'text-primary-foreground [--tile:var(--primary)]'
                  : 'text-primary [--tile:color-mix(in_oklab,var(--primary)_12%,var(--card))]',
              )}
            >
              {icon}
            </span>
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-[16px]',
                on && 'font-semibold',
              )}
            >
              {label}
            </span>
            <span
              aria-hidden
              className={cn(
                'flex size-[24px] shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                on ? 'border-primary' : 'border-muted-foreground/40',
              )}
            >
              {on && <span className="bg-primary size-[12px] rounded-full" />}
            </span>
          </button>
        )
      })}
    </div>
  )
}
