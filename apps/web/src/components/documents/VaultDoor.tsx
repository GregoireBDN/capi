import { cn } from '@capi/ui'
import { useId } from 'react'
import { VaultScan } from './VaultScan'

/**
 * What the vault is doing: shut, scanning a face, said yes, opening, then
 * the view going in.
 */
export type VaultPhase = 'closed' | 'scanning' | 'ok' | 'opening' | 'entering'

/** The scan shows at least this long, even when the vault answers at once. */
export const VAULT_SCAN_MIN_MS = 1200
/** The green « yes » before the wheel turns. */
export const VAULT_OK_MS = 350
/** The wheel, the bolts and the door, then the documents show. */
export const VAULT_OPENING_MS = 1600
/** The view diving into the open vault before its folders show. */
export const VAULT_ENTER_MS = 520

const METAL = 'fill-[#9aa7bb] dark:fill-[#5b6478]'
/** The door's thickness, in slices behind its front. */
const SLICES = Array.from({ length: 12 }, (_, i) => (i + 1) * 2.2)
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
 * The documents' vault, face on, on the page (no card), the owner's « C ·
 * Porte blindée » (2026-12-18). Pressing « Ouvrir » scans the face on the
 * door while Face ID checks (`scanning`), its corners go green (`ok`), then
 * the wheel turns half a round, the bolts slide in and the thick steel
 * door swings open on its hinges onto lit shelves (`opening`), and the view
 * dives in (`entering`: « qu'on rentre dans le coffre », the owner). With
 * « Réduire les animations » the caller opens at once.
 */
export function VaultDoor({ phase }: { phase: VaultPhase }) {
  return (
    <div
      aria-hidden
      data-testid="vault-door"
      data-phase={phase}
      className="relative mx-auto size-[240px] [transition:transform_520ms_cubic-bezier(0.55,0,0.85,0.35),opacity_220ms_linear_300ms] data-[phase=entering]:scale-[6] data-[phase=entering]:opacity-0"
    >
      {/* The door stays open while the view dives in. */}
      <div
        data-phase={phase === 'entering' ? 'opening' : phase}
        className="group absolute inset-0 [perspective:1000px] [transform-style:preserve-3d]"
      >
        <VaultInside />
        {/* The door, turning on its hinges (left edge). */}
        <div className="absolute inset-0 origin-[10px_50%] transition-transform duration-[750ms] ease-[cubic-bezier(0.32,0.72,0,1)] [transform-style:preserve-3d] group-data-[phase=opening]:delay-[850ms] group-data-[phase=opening]:[transform:rotateY(-112deg)]">
          <div className="absolute inset-[10px] rounded-[44px] bg-[#c3ccda] [backface-visibility:hidden] [transform:translateZ(-26px)_rotateY(180deg)] dark:bg-[#262d3c]">
            <div className="absolute inset-x-[40px] top-1/2 h-[12px] -translate-y-1/2 rounded-full bg-[#9aa7bb] dark:bg-[#5b6478]" />
          </div>
          {SLICES.map((depth) => (
            <div
              key={depth}
              className="absolute inset-[10px] rounded-[44px] bg-[linear-gradient(90deg,#b9c3d2,#8e9bb0)] dark:bg-[linear-gradient(90deg,#2f3647,#1a1f2b)]"
              style={{ transform: `translateZ(-${depth}px)` }}
            />
          ))}
          <div className="absolute inset-0 drop-shadow-[0_16px_20px_rgba(15,23,42,0.25)] [backface-visibility:hidden]">
            <DoorFront />
            <VaultScan />
          </div>
        </div>
      </div>
    </div>
  )
}

/** The front: steel, hinges, bolts, rivets, the light and the wheel. */
function DoorFront() {
  // An SVG gradient id: letters only (React's ids hold « : » or « « »).
  const steel = `vault-steel-${useId().replace(/[^\w-]/g, '')}`
  return (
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
            'transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-data-[phase=opening]:-translate-x-[20px] group-data-[phase=opening]:delay-[520ms]',
          )}
        />
      ))}
      <rect x={4} y={58} width={12} height={30} rx={4} className={METAL} />
      <rect x={4} y={152} width={12} height={30} rx={4} className={METAL} />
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
        className="stroke-white/60 dark:stroke-white/10"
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
          className="fill-[#b9c3d2] dark:fill-[#4a5368]"
        />
      ))}
      {/* The light: red, green once it is you. */}
      <circle
        cx={190}
        cy={50}
        r={6}
        className="fill-[#e5484d] transition-[fill] duration-200 group-data-[phase=ok]:fill-[#30a46c] group-data-[phase=opening]:fill-[#30a46c]"
      />
      <g className="origin-center transition-[transform,opacity] duration-[560ms] ease-[cubic-bezier(0.65,0,0.35,1)] [transform-box:fill-box] group-data-[phase=opening]:rotate-180 group-data-[phase=scanning]:opacity-25">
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
    </svg>
  )
}

/** The inside, shown once the door swings: dark shelves, lit from within. */
function VaultInside() {
  return (
    <div className="absolute inset-[10px] overflow-hidden rounded-[44px] bg-[#0f1424] opacity-0 shadow-[inset_0_12px_30px_rgba(0,0,0,0.7)] transition-opacity duration-150 [transform:translateZ(-30px)] group-data-[phase=opening]:opacity-100 group-data-[phase=opening]:delay-[850ms]">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,color-mix(in_srgb,var(--primary)_60%,transparent),transparent_65%)] opacity-0 transition-opacity duration-500 group-data-[phase=opening]:opacity-100 group-data-[phase=opening]:delay-[900ms]" />
      {['top-[14%]', 'top-[52%]'].map((top) => (
        <div
          key={top}
          className={cn(
            'absolute inset-x-[28px] flex h-[30%] items-end justify-center gap-[8px] border-b-4 border-white/15',
            top,
          )}
        >
          <span className="h-[70%] w-[20px] rounded-t-[3px] bg-white/20" />
          <span className="h-[88%] w-[24px] rounded-t-[3px] bg-white/30" />
          <span className="h-[58%] w-[16px] rounded-t-[3px] bg-white/15" />
          <span className="h-[78%] w-[20px] rounded-t-[3px] bg-white/25" />
        </div>
      ))}
    </div>
  )
}
