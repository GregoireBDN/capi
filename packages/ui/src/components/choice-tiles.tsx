'use client'

import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import * as React from 'react'

import { cn } from '../lib/utils'
import { IconDisc } from './icon-disc'
import { OptionRow } from './option-list'

/* ============================================================================
 * TYPES
 * ========================================================================= */

interface ChoiceTileOption<T extends string> {
  value: T
  /** Its name, under its icon (« Dépense »), or first on its row. */
  label: string
  icon?: React.ReactNode
  /**
   * The tile's colour once chosen (any CSS colour, `var(--…)` included):
   * a pastel tint of it, its text and icon in it. The primary colour
   * without one. Tiles and cards: a chosen row is always the primary colour.
   */
  color?: string
  /** Rows and cards: one short line under the name. */
  description?: React.ReactNode
  /** Rows only: a figure on the right (« +40,00 € »). */
  trailing?: React.ReactNode
  disabled?: boolean
}

type ChoiceTilesProps<T extends string> = Omit<
  React.ComponentProps<'div'>,
  'defaultValue' | 'dir' | 'onChange'
> & {
  options: readonly ChoiceTileOption<T>[]
  /** The chosen option; `null` before a first choice. */
  value: T | null
  onValueChange: (value: T) => void
  /**
   * `tiles` (default): equal tiles side by side, an icon over a short name.
   * `rows`: one option per row (an icon, its name, a short line, a figure),
   * for longer names or a line of explanation.
   * `cards`: one white card per option, a large disc in its colour beside
   * its name: the few big answers of a step (#1282).
   */
  layout?: 'tiles' | 'rows' | 'cards'
  /** Tiles per line (default: all on one line). */
  columns?: number
  /**
   * A tap moves on (a step of a sheet): tapping the chosen option picks it
   * again, an arrow key only moves the focus, rows end with a chevron.
   */
  advance?: boolean
  /** Drawn and announced as wrong (a required choice left empty). */
  invalid?: boolean
  disabled?: boolean
}

/** Keys that move the focus between tiles (Radix roving focus). */
const NAVIGATION_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
])

const TILE_CLASSES = [
  'group/tile flex min-w-0 flex-col items-center justify-center gap-1',
  // Pastel, no border, like `CategoryIcon`'s tile (#396).
  'rounded-xl px-1 py-2',
  // On a panel (`panel-surface`), a white card (#1251).
  'bg-(--control-fill,color-mix(in_srgb,var(--muted)_70%,transparent)) text-muted-foreground dark:bg-(--control-fill,color-mix(in_srgb,var(--muted)_50%,transparent))',
  'text-[15px] leading-tight font-semibold',
  'transition-colors outline-none',
  'hover:bg-muted hover:text-foreground',
  'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
  'disabled:pointer-events-none disabled:opacity-50',
  'aria-invalid:ring-destructive/60 aria-invalid:ring-2',
  // Chosen: a tint of its colour, the text in it (nudged towards the text
  // colour, so it reads in light and dark).
  'data-[state=on]:bg-[color-mix(in_srgb,var(--tile)_16%,var(--panel-tile,transparent))]',
  'data-[state=on]:hover:bg-[color-mix(in_srgb,var(--tile)_20%,var(--panel-tile,transparent))]',
  'data-[state=on]:text-[color-mix(in_oklab,var(--tile)_82%,var(--foreground))]',
  '[&_svg]:pointer-events-none [&_svg]:size-[22px] [&_svg]:shrink-0',
].join(' ')

/** A card of the `cards` layout: white, raised, ringed in its colour once chosen. */
const CARD_CLASSES = [
  'card-surface rounded-card bg-card text-foreground',
  'flex min-h-[72px] w-full items-center gap-3.5 px-3.5 py-3 text-left',
  'transition-shadow outline-none active:translate-y-px',
  'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
  'disabled:pointer-events-none disabled:opacity-50',
  'aria-invalid:ring-destructive/60 aria-invalid:ring-2',
  'data-[state=on]:ring-2 data-[state=on]:ring-(--tile)',
].join(' ')

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/** What every layout gives its item (value, focus, click). */
type ItemProps = Omit<
  React.ComponentProps<typeof ToggleGroupPrimitive.Item>,
  'children'
>

/** One option of the `tiles` layout. */
function ChoiceTile<T extends string>({
  option,
  item,
}: {
  option: ChoiceTileOption<T>
  item: ItemProps
}) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="choice-tile"
      style={
        { '--tile': option.color ?? 'var(--primary)' } as React.CSSProperties
      }
      className={cn(
        TILE_CLASSES,
        // A name alone is the whole tile: the text size of the page's fields.
        option.icon ? 'min-h-[60px]' : 'min-h-11 px-2 text-sm',
      )}
      {...item}
    >
      {option.icon && (
        <span aria-hidden className="flex">
          {option.icon}
        </span>
      )}
      <span
        className={cn(
          'w-full text-center',
          // Under an icon a name stays on one line; a name alone may
          // take two rather than lose its end (« Épargne salariale »).
          option.icon ? 'truncate' : 'text-balance',
        )}
      >
        {option.label}
      </span>
    </ToggleGroupPrimitive.Item>
  )
}

/** One option of the `cards` layout. */
function ChoiceCard<T extends string>({
  option,
  chosen,
  chevron,
  item,
}: {
  option: ChoiceTileOption<T>
  chosen: boolean
  /** A tap moves on: the card ends with a chevron. */
  chevron: boolean
  item: ItemProps
}) {
  const color = option.color ?? 'var(--primary)'
  return (
    <ToggleGroupPrimitive.Item
      data-slot="choice-tile"
      style={{ '--tile': color } as React.CSSProperties}
      className={CARD_CLASSES}
      {...item}
    >
      {option.icon && (
        // The same disc chosen or not (the owner, #1524): the ring and the
        // check say which one is chosen, never a disc turned inside out.
        <IconDisc size="xl" color={color} tone="tint">
          {option.icon}
        </IconDisc>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[18px] leading-tight font-semibold">
          {option.label}
        </span>
        {option.description && (
          <span className="text-muted-foreground block text-[14px] leading-snug font-normal">
            {option.description}
          </span>
        )}
      </span>
      {option.trailing}
      {chevron ? (
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-5 shrink-0"
        />
      ) : (
        // A round mark at the end: empty, or filled with a check once chosen.
        <span
          aria-hidden
          data-slot="choice-mark"
          className={cn(
            'grid size-[26px] shrink-0 place-items-center rounded-full',
            chosen
              ? 'bg-(--tile) text-white'
              : 'ring-foreground/20 ring-2 ring-inset',
          )}
        >
          {chosen && <CheckIcon className="size-4" strokeWidth={3} />}
        </span>
      )}
    </ToggleGroupPrimitive.Item>
  )
}

/**
 * Choice Tiles
 * The app's one way to pick one option among a few (#396, #1103). Tiles (the
 * owner's « A. Tuiles »): a row of equal pastel tiles without border, an
 * icon over a short name, the chosen one tinted with its colour. Rows: the
 * list look of `OptionRow` (#544), the chosen row a solid primary tile with
 * a check. Cards (#1282): one white card per option, a large disc in its
 * colour, ringed in it once chosen, with a round check at its end (#1524). Radio semantics like `SegmentedControl`: an arrow key moves to
 * the next option and chooses it, choosing the chosen option again keeps
 * it (unless `advance`).
 */
function ChoiceTiles<T extends string>({
  options,
  value,
  onValueChange,
  layout = 'tiles',
  columns,
  advance = false,
  invalid = false,
  disabled,
  className,
  style,
  onKeyDown,
  onPointerDown,
  ...props
}: ChoiceTilesProps<T>) {
  const arrowKey = React.useRef(false)
  const cards = layout === 'cards'
  const rows = layout === 'rows' || cards
  const select = (next: string) => {
    if (!advance && next && next !== value) onValueChange(next as T)
  }
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      role="radiogroup"
      data-slot="choice-tiles"
      data-layout={layout}
      aria-invalid={invalid || undefined}
      value={value ?? ''}
      onValueChange={select}
      disabled={disabled}
      orientation={rows ? 'vertical' : undefined}
      onKeyDown={(event) => {
        arrowKey.current = NAVIGATION_KEYS.has(event.key)
        onKeyDown?.(event)
      }}
      onPointerDown={(event) => {
        arrowKey.current = false
        onPointerDown?.(event)
      }}
      style={
        rows
          ? style
          : {
              gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))`,
              ...style,
            }
      }
      className={cn(
        cards
          ? 'flex flex-col gap-2.5'
          : rows
            ? 'flex flex-col gap-1'
            : 'grid gap-2',
        className,
      )}
      {...props}
    >
      {options.map((option) => {
        const item = {
          value: option.value,
          disabled: option.disabled,
          'aria-invalid': invalid || undefined,
          onClick: advance ? () => onValueChange(option.value) : undefined,
          onFocus: () => {
            // Selection follows the focus moved by an arrow key.
            if (arrowKey.current) {
              arrowKey.current = false
              select(option.value)
            }
          },
        }
        if (cards) {
          return (
            <ChoiceCard
              key={option.value}
              option={option}
              chosen={option.value === value}
              chevron={advance}
              item={item}
            />
          )
        }
        return rows ? (
          <ToggleGroupPrimitive.Item key={option.value} asChild {...item}>
            <OptionRow
              data-slot="choice-tile"
              selected={option.value === value}
              mark={advance ? 'chevron' : 'check'}
              className={cn(
                'group/choice mx-0 w-full',
                'aria-invalid:ring-destructive/60 aria-invalid:ring-2',
                // Names and lines wrap rather than lose their end, at the
                // sizes of the app's text (rem), not the picker's fixed px.
                '[&_[data-slot=option-label]]:text-base [&_[data-slot=option-label]]:whitespace-normal',
                '[&_[data-slot=option-detail]]:text-sm [&_[data-slot=option-detail]]:whitespace-normal',
              )}
              leading={
                option.icon ? (
                  <span
                    aria-hidden
                    className="bg-muted text-muted-foreground group-data-[selected]/choice:bg-primary-foreground/20 group-data-[selected]/choice:text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:size-4"
                  >
                    {option.icon}
                  </span>
                ) : undefined
              }
              label={option.label}
              detail={option.description}
              trailing={option.trailing}
            />
          </ToggleGroupPrimitive.Item>
        ) : (
          <ChoiceTile key={option.value} option={option} item={item} />
        )
      })}
    </ToggleGroupPrimitive.Root>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { ChoiceTiles, type ChoiceTileOption, type ChoiceTilesProps }
