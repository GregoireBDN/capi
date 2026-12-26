import { cn } from '@capi/ui'

/** What the vault is doing: shut, waiting for the answer, then opening. */
export type VaultPhase = 'closed' | 'checking' | 'opening'

/** The wheel, the bolts and the door, until the folders take over. */
export const VAULT_OPENING_MS = 760

/** A tint of the action blue on the page: bolts, hinges, the door's edge. */
const TINT = 'color-mix(in oklab, var(--primary) 26%, var(--background))'
const EDGE = 'color-mix(in oklab, var(--primary) 36%, var(--background))'
/** The door's thickness, in slices behind its front. */
const SLICES = [1.1, 2.2, 3.3, 4.4, 5.5, 6.6, 7.7]
const BOLTS = [50, 86, 122]
const HINGES = [46, 112]
const EASE_OUT = 'ease-[cubic-bezier(0.23,1,0.32,1)]'
/** Every size follows the door's width (`cqw`): it is drawn as wide as
 * its place allows (the owner, 2026-12-26: « que ça prenne plus toute la
 * page »). */
const SHAPE = 'absolute inset-[4.35cqw] rounded-[20.65cqw]'

/**
 * The documents' vault, face on, on the page (no card): a flat white door,
 * one blue wheel (the owner, 2026-12-26: the steel one looked « IA slop »).
 * Once the vault said yes (`opening`) the wheel turns half a round, the
 * bolts slide in and the door swings on its hinges onto the folders, the
 * three moves overlapping, in under a second. The door is the only thing
 * to touch, with no word beside it: at rest a ring breathes out of the
 * hub to say so, and the wheel pulses while the vault checks. With
 * « Réduire les animations » nothing breathes and the caller opens at once.
 */
export function VaultDoor({ phase }: { phase: VaultPhase }) {
  return (
    <div
      aria-hidden
      data-testid="vault-door"
      data-phase={phase}
      className="group @container relative aspect-square w-full"
    >
      <div className="absolute inset-0 [perspective:1500px]">
        <VaultInside />
        {/* The door, turning on its hinges (left edge). */}
        <div className="absolute inset-0 origin-[4.35cqw_50%] transition-transform duration-[560ms] ease-[cubic-bezier(0.32,0.72,0,1)] [transform-style:preserve-3d] group-data-[phase=opening]:delay-[340ms] group-data-[phase=opening]:[transform:rotateY(-102deg)]">
          <div
            className={cn(SHAPE, '[backface-visibility:hidden]')}
            style={{
              background: TINT,
              transform: 'translateZ(-8.2cqw) rotateY(180deg)',
            }}
          />
          {SLICES.map((depth) => (
            <div
              key={depth}
              className={SHAPE}
              style={{
                background: EDGE,
                transform: `translateZ(-${depth}cqw)`,
              }}
            />
          ))}
          <div className="absolute inset-0 [backface-visibility:hidden]">
            <svg viewBox="0 0 184 184" className="absolute inset-0 size-full">
              {BOLTS.map((y) => (
                <rect
                  key={y}
                  x={164}
                  y={y}
                  width={20}
                  height={12}
                  rx={5}
                  fill={TINT}
                  className={cn(
                    EASE_OUT,
                    'transition-transform duration-[260ms] group-data-[phase=opening]:-translate-x-[15px] group-data-[phase=opening]:delay-[140ms]',
                  )}
                />
              ))}
              {HINGES.map((y) => (
                <rect
                  key={y}
                  x={0}
                  y={y}
                  width={14}
                  height={26}
                  rx={5}
                  fill={TINT}
                />
              ))}
            </svg>
            <div className={cn(SHAPE, 'card-surface')} />
            <Wheel />
          </div>
        </div>
      </div>
    </div>
  )
}

/** The wheel: a ring, four grips on the diagonals, a hub. */
function Wheel() {
  return (
    <svg viewBox="0 0 184 184" className="absolute inset-0 size-full">
      {/* « Touch here »: a ring leaving the hub, at rest only. */}
      <circle
        cx={92}
        cy={92}
        r={10}
        className="fill-primary origin-center opacity-0 [transform-box:fill-box] motion-safe:group-data-[phase=closed]:animate-[vault-hint_2.6s_cubic-bezier(0.23,1,0.32,1)_infinite]"
      />
      <g
        fill="none"
        strokeWidth={9}
        strokeLinecap="round"
        className="stroke-primary origin-center transition-transform duration-[520ms] ease-[cubic-bezier(0.77,0,0.175,1)] group-data-[phase=checking]:animate-pulse group-data-[phase=opening]:rotate-180"
      >
        <circle cx={92} cy={92} r={33} />
        <path d="M104 104l22 22M80 104l-22 22M104 80l22-22M80 80L58 58" />
        <circle cx={92} cy={92} r={10} stroke="none" className="fill-primary" />
      </g>
    </svg>
  )
}

/** The inside, shown as the door swings: the folders to come, in small. */
function VaultInside() {
  return (
    <div
      className={cn(
        SHAPE,
        'bg-primary flex flex-col justify-center gap-[4.9cqw] px-[16.3cqw] opacity-0 group-data-[phase=opening]:opacity-100 group-data-[phase=opening]:delay-[340ms]',
      )}
    >
      {['opacity-95', 'opacity-80', 'opacity-65'].map((shade) => (
        <span
          key={shade}
          className={cn('bg-card h-[14.1cqw] rounded-[4.9cqw]', shade)}
        />
      ))}
    </div>
  )
}
