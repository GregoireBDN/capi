import { cn, wholeEuros } from '@capi/ui'
import { archArcs, archPoint } from '@capi/shared/arch-gauge'
import { useId } from 'react'
import type { ReactNode } from 'react'

export interface ArchPart {
  key: string
  /** Its weight; at or under zero it has no arc. */
  value: number
  /** A CSS colour. */
  color: string
  /** Drawn on its arc when the arc has room for it. */
  icon?: ReactNode
  /** The colour is pale: its icon is ink on a light theme, not white. */
  pale?: boolean
  /** Drawn in its colour as given, without the lighter start and deeper end. */
  flat?: boolean
}

/** The ring's radius: its circumference is 100, so a share is a length. */
const RING_RADIUS = 15.915
/** The gauge is the top half of the ring: 50 of its 100. */
const SHAPE = { half: 50, gap: 1.2, min: 1.5 }
const RING_WIDTH = 5.5
/** The arch ends on the view's bottom edge: the figure stands on that line. */
const VIEW = { width: 40, height: 20, centre: 20 }
/** The figure's size when it has the room. */
const FIGURE_REM = 2.625
/** The width left to the figure between the arch's feet, out of 100. */
const INSIDE_CQI = 54
/** Widths in the figure's narrow face, in em. */
const GLYPH_EM = { digit: 0.58, gap: 0.18, other: 0.7 }

/** How wide a figure is written, in em of its own size. */
function figureWidth(text: string): number {
  let width = 0
  for (const glyph of text) {
    if (/\d/.test(glyph)) width += GLYPH_EM.digit
    else if (/\s/u.test(glyph)) width += GLYPH_EM.gap
    else width += GLYPH_EM.other
  }
  return Math.max(width, 1)
}

/** The shortest arc that carries its icon. */
const ICON_ROOM = 5.5

/**
 * The gauge (« 4 · Jauge », 2026-12-19): a half ring from left to right
 * over the top, one arc per part as long as its share, a gap between, the
 * Néon's halo under it. What it is about is written under its arch by the
 * caller: `ArchFigure`.
 */
function ArchGauge({
  parts,
  glow,
}: {
  parts: readonly ArchPart[]
  /** The halo's colour: the biggest part's. */
  glow: string
}) {
  const id = useId()
  const arcs = archArcs(
    parts.map((part) => part.value),
    SHAPE,
  ).map((arc) => ({ ...arc, part: parts[arc.index] }))
  return (
    <>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        data-slot="section-gauge"
        className="relative size-full overflow-visible"
        style={{
          filter: `drop-shadow(0 0.5rem 1.25rem color-mix(in oklab, ${glow} 45%, transparent))`,
        }}
      >
        <defs>
          {/* Each arc lighter at its start, deeper at its end. */}
          {arcs.map(({ part }) => (
            <linearGradient
              key={part.key}
              id={`${id}-${part.key}`}
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop
                offset="0"
                style={{
                  stopColor: `color-mix(in oklab, ${part.color} 65%, white)`,
                }}
              />
              <stop
                offset="1"
                style={{
                  stopColor: `color-mix(in oklab, ${part.color} 85%, black)`,
                }}
              />
            </linearGradient>
          ))}
        </defs>
        {arcs.map(({ part, start, length }) => (
          <circle
            key={part.key}
            cx={VIEW.centre}
            cy={VIEW.centre}
            r={RING_RADIUS}
            fill="none"
            strokeWidth={RING_WIDTH}
            stroke={part.flat ? part.color : `url(#${id}-${part.key})`}
            strokeDasharray={`${length} ${100 - length}`}
            strokeDashoffset={-(SHAPE.half + start)}
          />
        ))}
      </svg>
      {arcs.map(({ part, middle, length }) => {
        if (!part.icon || length < ICON_ROOM) return null
        const point = archPoint(middle, SHAPE.half)
        return (
          <span
            key={part.key}
            aria-hidden="true"
            data-slot="arch-icon"
            // Centred on the middle of its arc's stroke, whatever its size.
            className={cn(
              'pointer-events-none absolute block -translate-x-1/2 -translate-y-1/2 text-white [&_svg]:block [&_svg]:size-[0.8rem]',
              part.pale && 'text-foreground dark:text-white',
            )}
            style={{
              left: `${((VIEW.centre + RING_RADIUS * point.x) / VIEW.width) * 100}%`,
              top: `${((VIEW.centre + RING_RADIUS * point.y) / VIEW.height) * 100}%`,
            }}
          >
            {part.icon}
          </span>
        )
      })}
    </>
  )
}

/**
 * A section's answer under the arch of its gauge: the figure in the narrow
 * face, whole euros, and one short line under it.
 */
export function ArchFigure({
  parts,
  label,
  value,
  above,
  children,
  className,
}: {
  parts: readonly ArchPart[]
  /** What the figure is, for screen readers. */
  label: string
  /** The figure, already written in whole euros. */
  value: string
  /** One short line just over the figure, inside the arch. */
  above?: ReactNode
  /** One short line under the arch. */
  children?: ReactNode
  className?: string
}) {
  // The biggest part lends its colour to the halo.
  const lead = parts.reduce<ArchPart | null>(
    (big, part) => (big && big.value >= part.value ? big : part),
    null,
  )
  // The figure's face has the no-break space, not the narrow one.
  const figure = wholeEuros(value)
  return (
    <div role="group" aria-label={label} className={cn('mx-auto', className)}>
      <div className="@container relative mx-auto aspect-[2/1] w-full max-w-[16rem]">
        <ArchGauge parts={parts} glow={lead?.color ?? 'transparent'} />
        {/* The figure stands on the line the arch ends on, at the same
            place whatever follows (the owner, 2026-12-27): its line box
            ends 0.14em under its digits, so it is moved down by as much. */}
        <div
          className="absolute inset-x-0 bottom-0 flex translate-y-[0.14em] flex-col items-center leading-none"
          // As big as the arch's inside lets it be: « 725 € » at its full
          // size, « 1 000 000 € » smaller, never over the arcs.
          style={{
            fontSize: `min(${FIGURE_REM}rem, ${(INSIDE_CQI / figureWidth(figure)).toFixed(2)}cqi)`,
          }}
        >
          {/* Just over the figure, inside the arch: the figure itself
              never moves. */}
          {above && <div className="mb-0.5 text-xs">{above}</div>}
          <span
            data-slot="arch-figure-value"
            className="font-figure block whitespace-nowrap"
          >
            {figure}
          </span>
        </div>
      </div>
      {/* Under the arch, never beside the figure. */}
      {children && <div className="mt-2 text-center">{children}</div>}
    </div>
  )
}
