import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * ICON DISC
 *
 * The one round badge in front of a row (#1101, direction E): a category's
 * colour, a monogram, a state. Before it, about fifty discs were drawn by
 * hand, each a little different (Disc ×3, Monogram ×2, round spans).
 * ========================================================================= */

/** Fixed pixels, whatever the root size (the app's rem is 22px). */
const SIZES = {
  /** 20px: inline, in a chip or a sentence. */
  xs: 'size-[20px] text-[11px] [&_svg]:size-[12px]',
  /** 28px: dense lists (a report, a sheet's lines). */
  sm: 'size-[28px] text-[13px] [&_svg]:size-[15px]',
  /** 32px: a list row (the default). */
  md: 'size-[32px] text-[14px] [&_svg]:size-[16px]',
  /** 40px: a row that leads its card (E's subscription rows). */
  lg: 'size-[40px] text-[16px] [&_svg]:size-[20px]',
  /** 56px: a screen's single subject (a sign-in method). */
  xl: 'size-[56px] text-[24px] [&_svg]:size-[28px]',
  /** 80px: what a money panel is about, on its card's top edge (#1631). */
  hero: 'size-[80px] text-[20px] [&_svg]:size-[34px]',
} as const

/**
 * How the colour fills the disc:
 * - `solid`: the colour, a white glyph (monograms, sections, methods);
 * - `tint`: the colour at ~14 %, the glyph in the colour nudged towards the
 *   text, readable in light and dark (categories, settings);
 * - `muted`: no colour, the muted surface (a neutral fact).
 */
type IconDiscTone = 'solid' | 'tint' | 'muted'

type IconDiscProps = Omit<React.ComponentProps<'span'>, 'color'> & {
  /** Any CSS colour (`#d97706`, `var(--chart-7)`); none → `muted`. */
  color?: string | null
  /** Default: `solid` with a colour, `muted` without. */
  tone?: IconDiscTone
  size?: IconDiscSize
  /** `circle` (default) or the rounded `tile` of category icons. */
  shape?: 'circle' | 'tile'
  /**
   * A name whose first letter is drawn, centred on its ink (#563), instead
   * of `children`.
   */
  monogram?: string
  /**
   * Accessible name. Leave it out when the row names the subject beside the
   * disc (the usual case): the disc is then hidden from screen readers.
   */
  label?: string
}

type IconDiscSize = keyof typeof SIZES

const TILE_RADIUS = {
  xs: 'rounded-[5px]',
  sm: 'rounded-[8px]',
  md: 'rounded-[9px]',
  lg: 'rounded-[12px]',
  xl: 'rounded-[16px]',
  hero: 'rounded-[22px]',
} as const

/** The first letter of a name, upper case; « ? » for an empty name. */
function monogramOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?'
}

function toneStyle(
  tone: IconDiscTone,
  color: string | null | undefined,
): React.CSSProperties | undefined {
  if (!color || tone === 'muted') return undefined
  if (tone === 'solid') return { backgroundColor: color }
  return {
    color: `color-mix(in oklab, ${color} 82%, var(--foreground))`,
    backgroundColor: `color-mix(in srgb, ${color} 14%, var(--panel-tile, transparent))`,
  }
}

/**
 * IconDisc
 * A round badge: an icon or a monogram on a colour.
 *
 * @example
 * <IconDisc color={item.categoryColor} monogram={item.name} />
 * <IconDisc color="var(--chart-1)" tone="tint"><WalletIcon /></IconDisc>
 * <IconDisc><ReceiptIcon /></IconDisc>
 */
function IconDisc({
  color,
  tone,
  size = 'md',
  shape = 'circle',
  monogram,
  label,
  className,
  style,
  children,
  ...props
}: IconDiscProps) {
  const resolved: IconDiscTone = tone ?? (color ? 'solid' : 'muted')
  return (
    <span
      data-slot="icon-disc"
      data-tone={resolved}
      data-size={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        'grid shrink-0 place-items-center leading-none font-semibold tabular-nums',
        SIZES[size],
        shape === 'circle' ? 'rounded-full' : TILE_RADIUS[size],
        (resolved === 'muted' || !color) && 'bg-muted text-muted-foreground',
        resolved === 'solid' && color && 'text-white',
        className,
      )}
      style={{ ...toneStyle(resolved, color), ...style }}
      {...props}
    >
      {monogram !== undefined ? (
        <span className="cap-trim">{monogramOf(monogram)}</span>
      ) : (
        children
      )}
    </span>
  )
}

export {
  IconDisc,
  monogramOf,
  type IconDiscProps,
  type IconDiscSize,
  type IconDiscTone,
}
