import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { cn } from '@capi/ui/lib/utils'
import { ChevronRightIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { Switch } from '@capi/ui'

/**
 * The Réglages list (#300), iPhone style like the transaction editor
 * (#280): groups of rows in a card, straight full-width hairlines between
 * them, each row its icon in a tinted square, its name, its current state
 * under it and a chevron when it opens a screen.
 */
export function SettingsGroup({
  label,
  className,
  children,
}: {
  /** Accessible name of the group (not shown). */
  label?: string
  className?: string
  children: ReactNode
}) {
  return (
    <ul
      aria-label={label}
      className={cn('glass-card rounded-card overflow-hidden py-1', className)}
    >
      {children}
    </ul>
  )
}

/**
 * A titled section of the Réglages list: its name above, then each setting
 * in its own card, space between them (no shared card, no lines).
 */
export function SettingsSection({
  title,
  className,
  children,
}: {
  /** Shown above the cards; also the section's accessible name. */
  title?: string
  className?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={title ? id : undefined}
      className={cn('space-y-2', className)}
    >
      {title && (
        <h2 id={id} className="text-muted-foreground px-3 text-sm font-medium">
          {title}
        </h2>
      )}
      <ul className="[&>li]:glass-card [&>li]:rounded-card space-y-2 [&>li]:overflow-hidden">
        {children}
      </ul>
    </section>
  )
}

/** Tints of the icon squares, from the theme's tokens. */
export const SETTINGS_TONES = {
  primary: 'bg-primary/12 text-primary',
  info: 'bg-info/12 text-info',
  success: 'bg-success/12 text-success',
  warning: 'bg-warning/15 text-warning',
  muted: 'bg-muted text-muted-foreground',
  danger: 'bg-destructive/12 text-destructive',
  violet: 'bg-chart-7/12 text-chart-7',
} as const

export type SettingsTone = keyof typeof SETTINGS_TONES

/** A row's icon in its tinted square. */
export function SettingsIcon({
  icon: Icon,
  tone,
}: {
  icon: LucideIcon | ComponentType
  tone: SettingsTone
}) {
  return (
    <span
      aria-hidden
      className={cn(
        // 32px whatever the root size (the app's rem is 22px).
        'flex size-[32px] shrink-0 items-center justify-center rounded-[8px] [&_svg]:size-[18px]',
        SETTINGS_TONES[tone],
      )}
    >
      <Icon />
    </span>
  )
}

/** Name and state of a row: the name is cut with …, the state wraps. */
function RowText({
  title,
  state,
  danger,
}: {
  title: string
  state?: ReactNode
  danger?: boolean
}) {
  return (
    <span className="block min-w-0 flex-1">
      <span
        className={cn(
          'block truncate font-medium',
          danger && 'text-destructive',
        )}
      >
        {title}
      </span>
      {state !== undefined && (
        // Wraps rather than cutting (« Mot de passe, aucune passkey, … »).
        <span className="text-muted-foreground block text-xs text-pretty">
          {/* Keeps the row's height while the state loads. */}
          {state || ' '}
        </span>
      )}
    </span>
  )
}

const ROW =
  'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left text-sm'

/** A row that opens its own screen: one link, its chevron last. */
export function SettingsLinkRow({
  to,
  icon,
  tone = 'muted',
  title,
  state,
  className,
}: {
  to: LinkProps['to']
  icon: LucideIcon
  tone?: SettingsTone
  title: string
  /** Current state under the name; `null` while it loads. */
  state?: ReactNode
  className?: string
}) {
  return (
    <li className={className}>
      <Link
        to={to}
        className={cn(
          ROW,
          'hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] focus-visible:ring-inset',
          'transition-colors',
        )}
      >
        <SettingsIcon icon={icon} tone={tone} />
        <RowText title={title} state={state} danger={tone === 'danger'} />
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </Link>
    </li>
  )
}

/** A row with a switch, saved at once (#539): the name is the switch's label. */
export function SettingsSwitchRow({
  icon,
  tone = 'muted',
  title,
  checked,
  onCheckedChange,
}: {
  icon: LucideIcon
  tone?: SettingsTone
  title: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <li className={ROW}>
      <SettingsIcon icon={icon} tone={tone} />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer font-medium">
        {title}
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </li>
  )
}

/**
 * A row with a switch whose name opens its detail (#722, a notification):
 * the name and its state are one button, the switch saves at once.
 */
export function SettingsSwitchDetailRow({
  icon,
  tone = 'muted',
  title,
  state,
  checked,
  disabled,
  onCheckedChange,
  onOpen,
}: {
  icon: LucideIcon
  tone?: SettingsTone
  title: string
  state?: ReactNode
  checked: boolean
  /** Locked (security): shown on, not changed. */
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
  onOpen: () => void
}) {
  return (
    <li className="flex min-h-14 w-full items-center gap-3 px-3 text-sm">
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          '-my-px flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left',
          'focus-visible:ring-ring/50 rounded-md outline-none focus-visible:ring-[3px]',
        )}
      >
        <SettingsIcon icon={icon} tone={tone} />
        <RowText title={title} state={state} />
      </button>
      <Switch
        aria-label={title}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      />
    </li>
  )
}

/** A row that does something at once (« Envoyer un essai », #721). */
export function SettingsButtonRow({
  icon,
  tone = 'muted',
  title,
  state,
  disabled,
  onClick,
}: {
  icon: LucideIcon
  tone?: SettingsTone
  title: string
  state?: ReactNode
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={cn(
          ROW,
          'hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] focus-visible:ring-inset',
          'transition-colors disabled:opacity-60',
        )}
      >
        <SettingsIcon icon={icon} tone={tone} />
        <RowText title={title} state={state} />
      </button>
    </li>
  )
}

/** A row that only shows a state (« Ajoutez Capi à l’écran d’accueil »). */
export function SettingsInfoRow({
  icon,
  tone = 'muted',
  title,
  state,
}: {
  icon: LucideIcon
  tone?: SettingsTone
  title: string
  state: ReactNode
}) {
  return (
    <li className={ROW}>
      <SettingsIcon icon={icon} tone={tone} />
      <RowText title={title} state={state} />
    </li>
  )
}

/**
 * A row with a label and its field or value (Compte): the label above, the
 * value under it on the full width of a narrow card, side by side from the
 * `@md` container width (a computer). Needs an `@container` ancestor.
 */
export function SettingsFieldRow({
  label,
  htmlFor,
  children,
}: {
  label: string
  /** The field's id, when the value is a field. */
  htmlFor?: string
  children: ReactNode
}) {
  const Label = htmlFor ? 'label' : 'span'
  return (
    <li className="flex min-h-14 flex-col justify-center gap-1 px-3 py-2 text-sm @md:flex-row @md:items-center @md:gap-3">
      <Label htmlFor={htmlFor} className="shrink-0 font-medium @md:w-16">
        {label}
      </Label>
      {children}
    </li>
  )
}
