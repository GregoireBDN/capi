import { cn } from '@capi/ui/lib/utils'
import { MODULES, MODULE_GROUPS } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import type { ReactNode } from 'react'

/**
 * One colour per section of Réglages › Modules, like every Réglages
 * section (the owner, 2026-12-12: « une couleur par section », never one
 * per module); neighbouring sections differ. A child takes its parent's.
 */
const SECTION_COLOURS: readonly string[] = [
  'var(--chart-5)',
  'var(--primary)',
  'var(--warning)',
  'var(--success)',
  'var(--chart-7)',
  'var(--info)',
]

/** The colour of `id`'s section (its parent's for a child). */
export function colourOf(id: ModuleId): string {
  const top = MODULES[id].dependsOn[0] ?? id
  const index = MODULE_GROUPS.findIndex((group) => group.modules.includes(top))
  return SECTION_COLOURS[index] ?? 'var(--muted-foreground)'
}

/** The drawing of each module, on a 64 × 44 box, in its colour `c` and pale tint `p`. */
type Drawing = (c: string, p: string) => ReactNode

const ROUND = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const

/** A four-pointed sparkle centred on (x, y), `r` from centre to tip. */
const sparkle = (x: number, y: number, r: number) => {
  const k = r * 0.28
  return `M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}z`
}

const assistant: Drawing = (c, p) => (
  <>
    <path
      d="M12 9h32a5 5 0 0 1 5 5v13a5 5 0 0 1-5 5H24l-7 5v-5h-5a5 5 0 0 1-5-5V14a5 5 0 0 1 5-5z"
      fill={p}
    />
    <path d={sparkle(28, 20.5, 8)} fill={c} />
    <path d={sparkle(52, 12, 4.5)} fill={c} opacity=".6" />
  </>
)

const subscriptions: Drawing = (c, p) =>
  [10, 20, 30].map((y, i) => (
    <g key={y}>
      <circle cx="14" cy={y + 2} r="3.5" fill={c} opacity={1 - i * 0.25} />
      <rect x="21" y={y} width={26 - i * 4} height="4" rx="2" fill={p} />
      <rect x="50" y={y} width="6" height="4" rx="2" fill={c} />
    </g>
  ))

const sharedExpenses: Drawing = (c, p) => (
  <>
    <circle cx="20" cy="22" r="8" fill={c} />
    <circle cx="44" cy="22" r="8" fill={p} />
    <path
      d="M29 19h6m-2-3 3 3-3 3"
      stroke={c}
      strokeWidth="2"
      fill="none"
      {...ROUND}
    />
    <path
      d="M35 27h-6m2 3-3-3 3-3"
      stroke={c}
      strokeWidth="2"
      fill="none"
      opacity=".5"
      {...ROUND}
    />
  </>
)

const sharedBudget: Drawing = (c, p) => (
  <>
    <circle cx="32" cy="22" r="12" fill={p} />
    <path d="M32 10a12 12 0 0 1 0 24z" fill={c} />
  </>
)

const envelopes: Drawing = (c, p) => (
  <>
    <rect x="14" y="10" width="36" height="22" rx="3" fill={p} />
    <path
      d="M14 12l18 11 18-11"
      stroke={c}
      strokeWidth="2.5"
      fill="none"
      {...ROUND}
    />
    <rect x="14" y="36" width="36" height="3" rx="1.5" fill={p} />
    <rect x="14" y="36" width="24" height="3" rx="1.5" fill={c} />
  </>
)

const investments: Drawing = (c, p) => (
  <>
    <path d="M8 34 20 26l9 5 12-13 15-7V38H8z" fill={p} opacity=".7" />
    <path
      d="M8 34 20 26l9 5 12-13 15-7"
      stroke={c}
      strokeWidth="3"
      fill="none"
      {...ROUND}
    />
  </>
)

const CANDLES = [
  { x: 16, top: 20, bottom: 32, body: [24, 30] },
  { x: 26, top: 14, bottom: 28, body: [18, 25] },
  { x: 36, top: 16, bottom: 26, body: [19, 23] },
  { x: 46, top: 8, bottom: 22, body: [11, 19] },
]
const pea: Drawing = (c, p) => (
  <>
    <rect x="8" y="36" width="48" height="2" rx="1" fill={p} />
    {CANDLES.map(({ x, top, bottom, body }, i) => (
      <g key={x}>
        <rect
          x={x - 0.75}
          y={top}
          width="1.5"
          height={bottom - top}
          rx=".75"
          fill={c}
          opacity=".5"
        />
        <rect
          x={x - 3}
          y={body[0]}
          width="6"
          height={body[1] - body[0]}
          rx="1.5"
          fill={i === 2 ? p : c}
        />
      </g>
    ))}
  </>
)

const lifeInsurance: Drawing = (c, p) => (
  <>
    <path d="M14 22a18 12 0 0 1 36 0z" fill={c} />
    <path
      d="M32 22v10a3 3 0 0 1-6 0"
      stroke={c}
      strokeWidth="2.2"
      fill="none"
      {...ROUND}
    />
    <ellipse cx="44" cy="34" rx="6" ry="2.5" fill={p} />
    <ellipse cx="44" cy="31" rx="6" ry="2.5" fill={p} />
    <ellipse cx="44" cy="28" rx="6" ry="2.5" fill={c} opacity=".6" />
  </>
)

const securities: Drawing = (c, p) => (
  <>
    <circle cx="32" cy="22" r="12" fill="none" stroke={p} strokeWidth="7" />
    <path
      d="M32 10a12 12 0 0 1 11.4 15.7"
      stroke={c}
      strokeWidth="7"
      fill="none"
    />
    <path
      d="M43.4 25.7A12 12 0 0 1 26 32.4"
      stroke={c}
      strokeWidth="7"
      fill="none"
      opacity=".55"
    />
  </>
)

const crypto: Drawing = (c, p) => (
  <>
    <circle cx="40" cy="22" r="10" fill={p} />
    <circle cx="24" cy="22" r="10" fill={c} />
    <path
      d="M22 17v10m0-10h3.5a2.5 2.5 0 0 1 0 5H22m0 0h4a2.5 2.5 0 0 1 0 5h-4"
      stroke="white"
      strokeWidth="1.8"
      fill="none"
      {...ROUND}
    />
  </>
)

const documents: Drawing = (c, p) => (
  <>
    <rect x="18" y="8" width="22" height="28" rx="3" fill={p} />
    <rect x="22" y="14" width="12" height="3" rx="1.5" fill={c} opacity=".6" />
    <rect x="22" y="20" width="14" height="3" rx="1.5" fill={c} opacity=".6" />
    <path
      d="M39 24v-3a4 4 0 0 1 8 0v3"
      stroke={c}
      strokeWidth="2.5"
      fill="none"
    />
    <rect x="36" y="24" width="14" height="12" rx="3" fill={c} />
  </>
)

const salary: Drawing = (c, p) => (
  <>
    <rect x="16" y="8" width="32" height="28" rx="3" fill={p} />
    {[14, 20, 26].map((y) => (
      <g key={y}>
        <rect
          x="20"
          y={y}
          width="14"
          height="3"
          rx="1.5"
          fill={c}
          opacity=".5"
        />
        <rect x="38" y={y} width="6" height="3" rx="1.5" fill={c} />
      </g>
    ))}
  </>
)

const forecast: Drawing = (c, p) => (
  <>
    <rect x="8" y="36" width="48" height="2" rx="1" fill={p} />
    <path
      d="M8 30 22 24l10 2"
      stroke={c}
      strokeWidth="3"
      fill="none"
      {...ROUND}
    />
    <path
      d="M32 26l22-10"
      stroke={c}
      strokeWidth="3"
      fill="none"
      strokeDasharray="1 5"
      {...ROUND}
    />
    <circle cx="54" cy="16" r="4" fill={c} />
  </>
)

const monthClose: Drawing = (c, p) => (
  <>
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <rect
        key={i}
        x={10 + i * 8}
        y="12"
        width="6"
        height="16"
        rx="2"
        fill={i < 4 ? c : p}
      />
    ))}
    <path
      d="M10 34l3 3 5-5"
      stroke={c}
      strokeWidth="2.2"
      fill="none"
      {...ROUND}
    />
  </>
)

/** « Essence » (#963): a car over its pot cut in two. */
const fuel: Drawing = (c, p) => (
  <>
    <path d="M18 20l3-7h22l3 7h2v6H16v-6z" fill={p} />
    <circle cx="23" cy="26" r="3" fill={c} />
    <circle cx="41" cy="26" r="3" fill={c} />
    <rect x="10" y="32" width="26" height="6" rx="3" fill={c} />
    <rect x="37" y="32" width="17" height="6" rx="3" fill={c} opacity=".45" />
  </>
)

const YEAR = [14, 20, 12, 24, 18, 28, 22, 16, 26, 20, 30, 24]
const yearReview: Drawing = (c, p) =>
  YEAR.map((h, i) => (
    <rect
      key={i}
      x={8 + i * 4.2}
      y={38 - h}
      width="3"
      height={h}
      rx="1.5"
      fill={i === 11 ? c : p}
    />
  ))

const DRAWINGS: { readonly [Id in ModuleId]: Drawing } = {
  assistant,
  subscriptions,
  'shared-expenses': sharedExpenses,
  'shared-budget': sharedBudget,
  fuel,
  envelopes,
  investments,
  pea,
  'life-insurance': lifeInsurance,
  securities,
  crypto,
  documents,
  salary,
  forecast,
  'month-close': monthClose,
  'year-review': yearReview,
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
}: {
  id: ModuleId
  className?: string
  /** Its background instead of the pale tint (a tile already tinted). */
  plate?: string
}) {
  const colour = colourOf(id)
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
      {DRAWINGS[id](colour, pale)}
    </svg>
  )
}
