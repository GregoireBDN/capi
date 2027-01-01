import { cn, wholeEuros } from '@capi/ui'
import {
  ARCH_ICON_ROOM as ICON_ROOM,
  ARCH_INSIDE as INSIDE_CQI,
  ARCH_RING,
  ARCH_SHAPE as SHAPE,
  ARCH_VIEW as VIEW,
  archArcs,
  archFigureWidth as figureWidth,
  archPoint,
} from '@capi/shared/arch-gauge'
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

/** The figure's size when it has the room. */
const FIGURE_REM = 2.625
const RING_RADIUS = ARCH_RING.radius
const RING_WIDTH = ARCH_RING.width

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
  /** The halo's colour: the biggest part's; none without it. */
  glow?: string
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
          filter:
            glow &&
            `drop-shadow(0 0.5rem 1.25rem color-mix(in oklab, ${glow} 45%, transparent))`,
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
              'pointer-events-none absolute block -translate-x-1/2 -translate-y-1/2 text-white [&_svg]:block [&_svg]:size-[0.8rem] [&_img]:size-[1rem] [&_img]:rounded-full',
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
  headName,
  value,
  above,
  children,
  halo = true,
  className,
}: {
  parts: readonly ArchPart[]
  /** What the figure is, for screen readers. */
  label: string
  /** What a phone's page header calls it, on a page of several (#1838). */
  headName?: string
  /** The figure, already written in whole euros. */
  value: string
  /** One short line just over the figure, inside the arch. */
  above?: ReactNode
  /** One short line under the arch. */
  children?: ReactNode
  /** The soft light under the arch; off when its biggest part is grey. */
  halo?: boolean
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
        <ArchGauge parts={parts} glow={halo ? lead?.color : undefined} />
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
            data-head-figure
            data-head-name={headName}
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
