import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { cn } from '@capi/ui/lib/utils'
import { ChevronRightIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type { ComponentType, ReactNode } from 'react'
import type { GlyphName } from '@capi/shared/phosphor.gen'
import type { SettingTone, SettingValue } from '@capi/shared/settings-list'
import { Switch, IconDisc } from '@capi/ui'
import { Glyph, SectionTitle } from '#/components/shared'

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

/** The solid tiles of the blocks (#1643), one colour a block. */
export const BLOCK_COLORS = {
  blue: 'var(--primary)',
  violet: 'var(--chart-7)',
  orange: 'var(--chart-2)',
  green: 'var(--done)',
  red: 'var(--destructive)',
} as const satisfies Record<SettingTone | 'red', string>

export interface SettingsTileLook {
  glyph: GlyphName
  tone: SettingTone | 'red'
}

/** A white glyph on a solid rounded square, like a phone's own settings. */
export function SettingsTile({
  glyph,
  tone,
  off = false,
  className,
}: SettingsTileLook & {
  /** Not kept, or going off: no colour. */
  off?: boolean
  className?: string
}) {
  return (
    <IconDisc
      color={off ? 'var(--muted-foreground)' : BLOCK_COLORS[tone]}
      tone="solid"
      shape="tile"
      className={cn(
        'size-[34px] [&_svg]:size-[21px]',
        off && 'opacity-60',
        className,
      )}
    >
      <Glyph name={glyph} />
    </IconDisc>
  )
}

/** « Rallumer » on a page whose module is off led to this row. */
const HIGHLIGHT = 'bg-primary/10'

interface RowLook {
  icon?: LucideIcon | ComponentType
  tone?: SettingsTone
  /** A solid icon, in place of `icon`. */
  tile?: SettingsTileLook
  /** A mark that is not ours to redraw (Google's « G »), on a pale tile. */
  mark?: ComponentType
}

function RowIcon({ icon, tone = 'muted', tile, mark: Mark }: RowLook) {
  if (tile) return <SettingsTile {...tile} />
  if (Mark)
    return (
      <IconDisc
        color={null}
        tone="tint"
        shape="tile"
        className="size-[34px] [&_svg]:size-[19px]"
      >
        <Mark />
      </IconDisc>
    )
  return icon ? <SettingsIcon icon={icon} tone={tone} /> : null
}

const PRESSED =
  'hover:bg-glass-fill focus-visible:bg-glass-fill focus-visible:ring-ring/50 outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-inset'

/** What is set now, on a row's right; never cut. */
function RowValue({ value }: { value?: SettingValue }) {
  if (!value) return null
  return (
    <>
      {/* A screen reader reads the two apart. */}{' '}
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
    </>
  )
}

/** A row that opens its own screen: one link, its chevron last. */
export function SettingsLinkRow({
  to,
  params,
  glyph,
  tone,
  title,
  value,
}: {
  to: LinkProps['to']
  params?: LinkProps['params']
  glyph: GlyphName
  tone: SettingTone | 'red'
  title: string
  value?: SettingValue
}) {
  return (
    <li>
      <Link
        to={to}
        params={params}
        className={cn(ROW, 'min-h-[54px]', PRESSED)}
      >
        <SettingsTile glyph={glyph} tone={tone} />
        <NameAndValue>
          <RowText title={title} /> <RowValue value={value} />
        </NameAndValue>
        <Chevron />
      </Link>
    </li>
  )
}

/**
 * The words beside the name, or under it where both don't fit: never beside
 * a name cut in two.
 */
function NameAndValue({ children }: { children: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 [&>span:first-child]:flex-auto">
      {children}
    </span>
  )
}

/** A row with a switch, saved at once (#539): the name is the switch's label. */
export function SettingsSwitchRow({
  id: rowId,
  title,
  state,
  highlighted,
  checked,
  onCheckedChange,
  ...look
}: RowLook & {
  id?: string
  title: string
  /** A few words under the name. */
  state?: string
  /** The row a link led to. */
  highlighted?: boolean
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  const id = useId()
  return (
    <li
      id={rowId}
      className={cn(ROW, look.tile && 'min-h-[54px]', highlighted && HIGHLIGHT)}
    >
      <RowIcon {...look} />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <RowText title={title} state={state} />
      </label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </li>
  )
}

/**
 * A row with a switch and its detail one tap away (a subject, a module):
 * under the name, a small button of its own says what is set and opens it
 * (the owner, 2026-12-29: a bare › before a switch did not look like
 * something to tap). The name opens it too; the switch saves at once.
 */
export function SettingsSwitchDetailRow({
  id,
  highlighted,
  tile,
  title,
  open,
  checked,
  onCheckedChange,
  onOpen,
}: {
  id?: string
  /** The row a link led to. */
  highlighted?: boolean
  tile: SettingsTileLook
  title: string
  /** The button's words: « 4 sur 7 ». */
  open: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  onOpen: () => void
}) {
  return (
    <li
      id={id}
      className={cn(
        'flex min-h-[72px] w-full items-center gap-3 px-3 text-sm',
        highlighted && HIGHLIGHT,
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'group flex min-h-[72px] min-w-0 flex-1 items-center gap-3 py-2 text-left',
          'focus-visible:ring-ring/50 rounded-md outline-none focus-visible:ring-[3px]',
        )}
      >
        <SettingsTile {...tile} />
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-medium text-pretty hyphens-auto">
            {title}
          </span>{' '}
          <span className="bg-primary/12 text-primary group-hover:bg-primary/20 mt-1 inline-flex max-w-full items-center gap-0.5 rounded-full py-[3px] pr-1.5 pl-2.5 text-xs font-semibold transition-colors">
            {open}
            <ChevronRightIcon aria-hidden className="size-3.5 shrink-0" />
          </span>
        </span>
      </button>
      <Switch
        aria-label={title}
        checked={checked}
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
  title,
  state,
  value,
  opens = false,
  disabled,
  onClick,
  ...look
}: RowLook & {
  title: string
  state?: ReactNode
  /** On the right, never cut; `warn` when it asks for something. */
  value?: SettingValue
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
          (look.tile || look.mark) && 'min-h-[54px]',
          PRESSED,
          'disabled:opacity-60',
        )}
      >
        <RowIcon {...look} />
        <NameAndValue>
          <RowText title={title} state={state} /> <RowValue value={value} />
        </NameAndValue>
        {opens && <Chevron />}
      </button>
    </li>
  )
}

/** A row that only shows a state (« Ajoutez Capi à l’écran d’accueil »). */
export function SettingsInfoRow({
  title,
  state,
  ...look
}: RowLook & {
  title: string
  state: ReactNode
}) {
  return (
    <li className={ROW}>
      <RowIcon {...look} />
      <RowText title={title} state={state} />
    </li>
  )
}
