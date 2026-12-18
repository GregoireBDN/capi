import { cn } from '@capi/ui'
import { useId } from 'react'

/** How long the door takes to open, then the documents show. */
export const VAULT_OPENING_MS = 1500

const METAL = 'fill-[#9aa7bb] dark:fill-[#5b6478]'

/** The three bolts on the door's opening edge, in px from the top. */
const BOLTS = [62, 113, 164]
/** The wheel's four grips, on the diagonals. */
const SPOKES = [45, 135, 225, 315]
const RIVETS = [
  [24, 24],
  [216, 24],
  [24, 216],
  [216, 216],
]

/**
 * The documents' vault, drawn on the page (no card): a steel door, its
 * hinges on the left, three bolts out on the right, a blue wheel and a
 * red light. `opening` plays the owner's « C · Porte blindée »
 * (2026-12-18): the wheel turns half a round, the bolts slide in and the
 * light goes green, then the door swings open on its hinges onto a lit
 * inside (`VAULT_OPENING_MS` in all). With « Réduire les animations »
 * the caller opens at once and none of it plays.
 */
export function VaultDoor({ opening }: { opening: boolean }) {
  // An SVG gradient id: letters only (React's ids hold « : » or « « »).
  const steel = `vault-steel-${useId().replace(/[^\w-]/g, '')}`
  return (
    <div
      aria-hidden
      data-testid="vault-door"
      data-state={opening ? 'opening' : 'closed'}
      className="group relative mx-auto size-60 [perspective:1100px]"
    >
      <VaultInside />
      {/* The door, turning on its hinges (left edge). */}
      <div className="absolute inset-0 origin-left drop-shadow-[0_18px_22px_rgba(15,23,42,0.28)] transition-transform duration-[650ms] ease-[cubic-bezier(0.32,0.72,0,1)] group-data-[state=opening]:delay-[820ms] group-data-[state=opening]:[transform:rotateY(-108deg)]">
        <svg viewBox="0 0 240 240" className="size-full overflow-visible">
          <defs>
            <linearGradient id={steel} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0"
                className="[stop-color:#f3f6fa] dark:[stop-color:#465066]"
              />
              <stop
                offset="1"
                className="[stop-color:#cdd5e1] dark:[stop-color:#262d3c]"
              />
            </linearGradient>
          </defs>
          {/* Bolts, out of the opening edge, sliding back into the door. */}
          {BOLTS.map((y) => (
            <rect
              key={y}
              x={212}
              y={y}
              width={26}
              height={14}
              rx={5}
              className={cn(
                METAL,
                'transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-data-[state=opening]:-translate-x-5 group-data-[state=opening]:delay-[520ms]',
              )}
            />
          ))}
          <rect x={4} y={58} width={12} height={30} rx={4} className={METAL} />
          <rect x={4} y={152} width={12} height={30} rx={4} className={METAL} />
          {/* The steel: body, its lit edge, then a sunk panel. */}
          <rect
            x={10}
            y={10}
            width={220}
            height={220}
            rx={44}
            fill={`url(#${steel})`}
          />
          <rect
            x={10.5}
            y={10.5}
            width={219}
            height={219}
            rx={43.5}
            fill="none"
            className="stroke-white/70 dark:stroke-white/10"
          />
          <rect
            x={32}
            y={32}
            width={176}
            height={176}
            rx={30}
            strokeWidth={3}
            className="fill-[#e3e8f0] stroke-[#c2cbd9] dark:fill-[#2b3243] dark:stroke-[#1d2330]"
          />
          {RIVETS.map(([cx, cy]) => (
            <circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r={4}
              className="fill-[#b7c2d3] dark:fill-[#4a5368]"
            />
          ))}
          {/* The light: red, green once the bolts are in. */}
          <circle
            cx={190}
            cy={50}
            r={6}
            className="fill-[#e5484d] transition-[fill] duration-200 group-data-[state=opening]:fill-[#30a46c] group-data-[state=opening]:delay-[560ms]"
          />
          <VaultWheel />
        </svg>
      </div>
    </div>
  )
}

/** The wheel, turning half a round on its hub. */
function VaultWheel() {
  return (
    <g className="origin-center transition-transform duration-[560ms] ease-[cubic-bezier(0.65,0,0.35,1)] [transform-box:fill-box] group-data-[state=opening]:rotate-180">
      {SPOKES.map((angle) => (
        <g key={angle} transform={`rotate(${angle} 120 120)`}>
          <line
            x1={120}
            y1={120}
            x2={120}
            y2={52}
            strokeWidth={10}
            strokeLinecap="round"
            className="stroke-primary"
          />
          <circle cx={120} cy={50} r={11} className="fill-primary" />
          <circle cx={117} cy={47} r={3.5} className="fill-white/35" />
        </g>
      ))}
      <circle
        cx={120}
        cy={120}
        r={44}
        fill="none"
        strokeWidth={9}
        className="stroke-primary"
      />
      <circle cx={120} cy={120} r={22} className="fill-primary" />
      <circle cx={120} cy={120} r={9} className="fill-white/90" />
    </g>
  )
}

/** The inside, seen once the door swings: dark, lit from within. */
function VaultInside() {
  return (
    <div className="absolute inset-[10px] overflow-hidden rounded-[44px] bg-[#0f1424] opacity-0 shadow-[inset_0_10px_30px_rgba(0,0,0,0.6)] transition-opacity duration-100 group-data-[state=opening]:opacity-100 group-data-[state=opening]:delay-[800ms]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,color-mix(in_srgb,var(--primary)_55%,transparent),transparent_65%)] opacity-0 transition-opacity duration-500 group-data-[state=opening]:opacity-100 group-data-[state=opening]:delay-[900ms]" />
      {/* Two shelves of folders. */}
      {['top-[16%]', 'top-[52%]'].map((top) => (
        <div
          key={top}
          className={cn(
            'absolute inset-x-7 flex h-[30%] items-end justify-center gap-2 border-b-4 border-white/15',
            top,
          )}
        >
          <span className="h-[70%] w-5 rounded-t-sm bg-white/20" />
          <span className="h-[85%] w-6 rounded-t-sm bg-white/30" />
          <span className="h-[60%] w-4 rounded-t-sm bg-white/15" />
          <span className="h-[78%] w-5 rounded-t-sm bg-white/25" />
        </div>
      ))}
    </div>
  )
}
