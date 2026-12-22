'use client'

import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import * as React from 'react'

import { cn } from '../lib/utils'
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
   * without one. Tiles only: a chosen row is always the primary colour.
   */
  color?: string
  /** Rows only: one short line under the name. */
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
   */
  layout?: 'tiles' | 'rows'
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

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * Choice Tiles
 * The app's one way to pick one option among a few (#396, #1103). Tiles (the
 * owner's « A. Tuiles »): a row of equal pastel tiles without border, an
 * icon over a short name, the chosen one tinted with its colour. Rows: the
 * list look of `OptionRow` (#544), the chosen row a solid primary tile with
 * a check. Radio semantics like `SegmentedControl`: an arrow key moves to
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
  const rows = layout === 'rows'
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
      className={cn(rows ? 'flex flex-col gap-1' : 'grid gap-2', className)}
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
          <ToggleGroupPrimitive.Item
            key={option.value}
            data-slot="choice-tile"
            style={
              {
                '--tile': option.color ?? 'var(--primary)',
              } as React.CSSProperties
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
      })}
    </ToggleGroupPrimitive.Root>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { ChoiceTiles, type ChoiceTileOption, type ChoiceTilesProps }
