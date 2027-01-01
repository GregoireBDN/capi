import { ChevronRightIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import * as React from 'react'

import { cn } from '../lib/utils'
import { IconDisc } from './icon-disc'
import { Switch } from './switch'

/**
 * A group of settings, iPhone style (#280, the transaction editor): a white
 * card without border or lines between its rows (#508; #1246, the owner's
 * « Lignes blanches »: no grey block).
 */
export const SETTING_GROUP_CLASS =
  'card-surface overflow-hidden rounded-card py-1.5'

/** A row of a group: square, hover and focus inside its card. */
export const SETTING_ROW_CLASS =
  'hover:bg-muted focus-visible:ring-ring/50 flex min-h-9 w-full items-center gap-3 px-3 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-inset'

/*
 * The app's body sets `overflow-wrap: anywhere` (no sideways scroll at
 * 320px), which lets a flex item shrink below its longest word and break it
 * (« Catégori / e », #325). The labels below use `break-normal`: they wrap
 * between their words only.
 */

/** What leads a row (#1246): its icon on a disc of its colour. */
function SettingDisc({
  icon: Icon,
  color = 'var(--primary)',
  solid = false,
}: {
  icon: LucideIcon
  color?: string
  /** The colour itself under a white icon: an account. */
  solid?: boolean
}) {
  return (
    <IconDisc
      color={color}
      tone={solid ? 'solid' : 'tint'}
      size="lg"
      data-slot="setting-icon"
    >
      <Icon />
    </IconDisc>
  )
}

/** A row of `SettingRow` / `SettingSwitchRow`: a 56px line, 16px words. */
const SETTING_LINE_CLASS = 'min-h-[56px] text-[16px]'

/**
 * A row that opens a screen: icon, label, value and ›. The label keeps its
 * width and the value is cut with « … »; a label too long for the row
 * (« Corriger montant ou date » at 320px) wraps between its words and puts
 * its value under it.
 */
function SettingRow({
  icon,
  color,
  solid,
  label,
  value,
  className,
  ...props
}: Omit<React.ComponentProps<'button'>, 'value' | 'children' | 'color'> & {
  icon: LucideIcon
  /** The disc's colour (`var(--chart-2)`); the primary colour by default. */
  color?: string
  /** The colour itself under a white icon: an account. */
  solid?: boolean
  label: string
  value?: React.ReactNode
}) {
  return (
    <button
      type="button"
      data-slot="setting-row"
      className={cn(SETTING_ROW_CLASS, SETTING_LINE_CLASS, className)}
      {...props}
    >
      <SettingDisc icon={icon} color={color} solid={solid} />
      {value === undefined ? (
        <span data-slot="setting-label" className="flex-1 py-2 break-normal">
          {label}
        </span>
      ) : (
        // One line that wraps: the value (no width of its own) takes what
        // is left beside the label, cut with « … », and goes under it only
        // when the label alone fills the row.
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
          <span data-slot="setting-label" className="break-normal">
            {label}
          </span>
          <span
            data-slot="setting-value"
            className="text-muted-foreground min-w-0 flex-[1_1_0%] truncate text-right"
          >
            {value}
          </span>
        </span>
      )}
      <ChevronRightIcon
        className="text-muted-foreground size-[18px] shrink-0"
        aria-hidden="true"
      />
    </button>
  )
}

/** A row with a switch, saved at once. */
function SettingSwitchRow({
  icon,
  color,
  label,
  checked,
  onCheckedChange,
}: {
  icon: LucideIcon
  /** The disc's colour; the primary colour by default. */
  color?: string
  label: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  const id = React.useId()
  return (
    <div
      data-slot="setting-switch-row"
      className={cn('flex items-center gap-3 px-3', SETTING_LINE_CLASS)}
    >
      <SettingDisc icon={icon} color={color} />
      <label
        htmlFor={id}
        data-slot="setting-label"
        className="flex-1 cursor-pointer py-2 break-normal"
      >
        {label}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

/**
 * A note typed in the card (#1708): « Ajouter une note » while there is none,
 * then « Note » over its words, whole, on as many lines as they need. A line
 * with no title was read as Capi's own words.
 */
function SettingNoteRow({
  icon,
  color,
  value,
  ...props
}: Omit<React.ComponentProps<'textarea'>, 'value' | 'rows' | 'placeholder'> & {
  icon: LucideIcon
  /** The disc's colour; the primary colour by default. */
  color?: string
  value: string
}) {
  return (
    <label
      data-slot="setting-note-row"
      className={cn(
        'group/note flex cursor-text items-center gap-3 px-3 py-1.5',
        SETTING_LINE_CLASS,
      )}
    >
      <SettingDisc icon={icon} color={color} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span
          aria-hidden
          className={cn(
            'text-muted-foreground text-[14px] leading-[18px]',
            !value && 'hidden group-focus-within/note:block',
          )}
        >
          Note
        </span>
        <textarea
          aria-label="Note"
          rows={1}
          placeholder="Ajouter une note"
          value={value}
          className="placeholder:text-muted-foreground field-sizing-content max-h-[8lh] w-full resize-none bg-transparent leading-snug outline-none"
          {...props}
        />
      </span>
    </label>
  )
}

export { SettingDisc, SettingNoteRow, SettingRow, SettingSwitchRow }
