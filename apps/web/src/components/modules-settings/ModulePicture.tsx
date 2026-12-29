import { cn } from '@capi/ui/lib/utils'
import { moduleSection } from '@capi/shared/module-settings'
import { MODULE_PICTURES } from '@capi/shared/module-pictures'
import type { Paint, Shape } from '@capi/shared/module-pictures'
import type { ModuleId } from '@capi/shared/modules'

/**
 * One colour per section of Réglages › Modules, like every Réglages
 * section (the owner, 2026-12-12: « une couleur par section », never one
 * per module), the phone app's (#1543); neighbouring sections differ. A
 * child takes its parent's.
 */
const SECTION_COLOURS: readonly string[] = [
  'var(--chart-5)',
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-7)',
  'var(--chart-4)',
]

/** The colour of `id`'s section (its parent's for a child). */
export function colourOf(id: ModuleId): string {
  return SECTION_COLOURS[moduleSection(id)] ?? 'var(--muted-foreground)'
}

/** One shape of a picture, in its colour `c` and pale tint `p`. */
function Drawn({ shape, c, p }: { shape: Shape; c: string; p: string }) {
  const { kind, fill, stroke, round, dash, ...rest } = shape
  const paints: Record<Paint, string> = { c, p, white: 'white' }
  const look = {
    ...rest,
    fill: fill ? paints[fill] : 'none',
    stroke: stroke && paints[stroke],
    strokeDasharray: dash,
    ...(round &&
      ({ strokeLinecap: 'round', strokeLinejoin: 'round' } as const)),
  }
  if (kind === 'path') return <path {...look} />
  if (kind === 'circle') return <circle {...look} />
  if (kind === 'ellipse') return <ellipse {...look} />
  return <rect {...look} />
}

/**
 * A module's small picture (#981, the owner's « B · Vignette »): what its
 * screen looks like, drawn in its colour on its pale tint, so the module is
 * recognised before its name is read. Decorative: the name says it.
 */
export function ModulePicture({
  id,
  className,
  plate,
  colour = colourOf(id),
}: {
  id: ModuleId
  className?: string
  /** Its background instead of the pale tint (a tile already tinted). */
  plate?: string
  /** Drawn in this colour instead of its section's (the welcome's one blue). */
  colour?: string
}) {
  const pale = `color-mix(in oklab, ${colour} 30%, var(--card))`
  return (
    <svg
      viewBox="0 0 64 44"
      aria-hidden
      data-testid={`module-picture-${id}`}
      className={cn('shrink-0 rounded-[10px]', className)}
      style={{
        background: plate ?? `color-mix(in oklab, ${colour} 14%, var(--card))`,
      }}
    >
      {MODULE_PICTURES[id].map((shape, index) => (
        <Drawn key={index} shape={shape} c={colour} p={pale} />
      ))}
    </svg>
  )
}
