import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { cn } from '@capi/ui/lib/utils'
import { ChevronRightIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { Switch, IconDisc } from '@capi/ui'
import { SectionTitle } from '#/components/shared'

/** The colour of a setting's disc, the same in the phone app (#1543). */
const TONE_COLORS = {
  primary: 'var(--primary)',
  info: 'var(--chart-1)',
  success: 'var(--chart-3)',
  green: 'var(--chart-6)',
  warning: 'var(--warning)',
  danger: 'var(--destructive)',
  violet: 'var(--chart-7)',
  /** No colour of its own: the grey disc. */
  muted: null,
} as const

export type SettingsTone = keyof typeof TONE_COLORS

/** A row's icon in its colour, on a pale disc of it. */
export function SettingsIcon({
  icon: Icon,
  tone,
  className,
}: {
  icon: LucideIcon | ComponentType
  tone: SettingsTone
  className?: string
}) {
  return (
    <IconDisc
      color={TONE_COLORS[tone]}
      tone="tint"
      className={cn('size-[36px] [&_svg]:size-[17px]', className)}
    >
      <Icon />
    </IconDisc>
  )
}

/**
 * Several settings in one card (#300), its title above it in bold like
 * every section of the page (#1543).
 */
export function SettingsGroup({
  title,
  label,
  className,
  children,
}: {
  /** Shown above the card; also the group's accessible name. */
  title?: string
  /** Accessible name of a group with no title. */
  label?: string
  className?: string
  children: ReactNode
}) {
  const id = useId()
  const list = (
    <ul
      aria-label={label}
      className={cn(
        'card-surface rounded-card overflow-hidden py-1',
        className,
      )}
    >
      {children}
    </ul>
  )
  if (!title) return list
  return (
    <section aria-labelledby={id}>
      <SectionTitle id={id} title={title} wrap />
      {list}
    </section>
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
    <section aria-labelledby={title ? id : undefined} className={className}>
      {title && <SectionTitle id={id} title={title} wrap />}
      <ul className="[&>li]:card-surface [&>li]:rounded-card space-y-2 [&>li]:overflow-hidden">
        {children}
      </ul>
    </section>
  )
}

/** Name and state of a row: both wrap, a name is never cut (#1543). */
function RowText({ title, state }: { title: string; state?: ReactNode }) {
  return (
    <span className="block min-w-0 flex-1">
      <span className="block leading-snug font-medium text-pretty hyphens-auto">
        {title}
      </span>
      {state !== undefined && (
        // Wraps rather than cutting (« Mot de passe, aucune passkey, … »).
        <span className="text-muted-foreground block text-xs text-pretty">
          {/* Keeps the row's height while the state loads. */}
          {state || ' '}
        </span>
      )}
    </span>
  )
}

function Chevron({ className }: { className?: string }) {
  return (
    <ChevronRightIcon
      aria-hidden
      className={cn('text-muted-foreground size-4 shrink-0', className)}
    />
  )
}

const ROW =
  'flex min-h-[64px] w-full items-center gap-3 px-3 py-2 text-left text-sm'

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
          'hover:bg-glass-fill focus-visible:bg-glass-fill focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] focus-visible:ring-inset',
          'transition-colors',
        )}
      >
        <SettingsIcon icon={icon} tone={tone} />
        <RowText title={title} state={state} />
        <Chevron />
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
 * the name, its state and the chevron are one button, the switch saves at
 * once.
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
    <li className="flex min-h-[60px] w-full items-center gap-[10px] px-3 text-sm">
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          '-my-px flex min-h-[60px] min-w-0 flex-1 items-center gap-[12px] py-2 text-left',
          'focus-visible:ring-ring/50 rounded-md outline-none focus-visible:ring-[3px]',
        )}
      >
        <SettingsIcon icon={icon} tone={tone} />
        <RowText title={title} state={state} />
        {/* A 320px phone keeps the width for the name. */}
        <Chevron className="max-[359px]:hidden" />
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

/**
 * A row that does something at once (« Envoyer un essai », #721), or opens a
 * panel with `opens`: its chevron, and what is set in a word or two on its
 * right (« 1 moyen », Sécurité).
 */
export function SettingsButtonRow({
  icon,
  tone = 'muted',
  title,
  state,
  value,
  opens = false,
  disabled,
  onClick,
}: {
  icon: LucideIcon | ComponentType
  tone?: SettingsTone
  title: string
  state?: ReactNode
  /** On the right, never cut; `warn` when it asks for something. */
  value?: { words: string; warn?: boolean }
  /** It opens a panel: a chevron, last. */
  opens?: boolean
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
          'hover:bg-glass-fill focus-visible:bg-glass-fill focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] focus-visible:ring-inset',
          'transition-colors disabled:opacity-60',
        )}
      >
        <SettingsIcon icon={icon} tone={tone} />
        {/* A narrow phone has the words under the name, never beside half
            of it. */}
        <span className="flex min-w-0 flex-1 items-center gap-3 max-[359px]:flex-col max-[359px]:items-start max-[359px]:gap-0">
          <RowText title={title} state={state} />
          {value && (
            <span
              className={cn(
                'shrink-0 text-xs whitespace-nowrap',
                value.warn
                  ? 'font-medium text-amber-700 dark:text-amber-300'
                  : 'text-muted-foreground',
              )}
            >
              {value.words}
            </span>
          )}
        </span>
        {opens && <Chevron />}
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
