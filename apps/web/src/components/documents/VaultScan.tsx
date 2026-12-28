import {
  VAULT_SCAN_BOX,
  VAULT_SCAN_CORNERS,
  VAULT_SCAN_FACE,
  VAULT_SCAN_RING_RADIUS,
  VAULT_SCAN_TICK,
} from '@capi/shared/vault-scan'
import type { VaultPhase } from '@capi/shared/vault-scan'

const EASE_OUT = 'ease-[cubic-bezier(0.23,1,0.32,1)]'

/**
 * The closed vault: a face scan, alone on the page (the owner's « Cadre »,
 * 2026-12-26, after the steel door then a flat one: « une animation sur le
 * scan du visage plutôt que du coffre »). At rest the frame breathes, which
 * says it can be touched; while the vault checks it closes on the face;
 * once it said yes the corners give way to a green ring that draws itself
 * around a tick. Drawn with the page's colours, as wide as its place. With
 * « Réduire les animations » nothing breathes and the caller opens at once.
 */
export function VaultScan({ phase }: { phase: VaultPhase }) {
  return (
    <svg
      aria-hidden
      data-testid="vault-scan"
      data-phase={phase}
      viewBox={`0 0 ${VAULT_SCAN_BOX} ${VAULT_SCAN_BOX}`}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="group block aspect-square w-full overflow-visible"
    >
      <g className="origin-center group-data-[phase=ok]:scale-[0.86] motion-safe:group-data-[phase=checking]:animate-[vault-grip_620ms_cubic-bezier(0.77,0,0.175,1)_infinite_alternate] motion-safe:group-data-[phase=closed]:animate-[vault-breathe_2.4s_cubic-bezier(0.77,0,0.175,1)_infinite_alternate]">
        {VAULT_SCAN_CORNERS.map((d) => (
          <path
            key={d}
            d={d}
            strokeWidth={9}
            className={`stroke-primary transition-opacity duration-[180ms] ${EASE_OUT} group-data-[phase=ok]:opacity-0`}
          />
        ))}
      </g>
      <g
        strokeWidth={8}
        className={`stroke-primary origin-center transition-[opacity,scale] duration-[260ms] ${EASE_OUT} group-data-[phase=ok]:scale-[0.85] group-data-[phase=ok]:opacity-0`}
      >
        {VAULT_SCAN_FACE.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {/* The yes: a ring drawn from the top, then its tick. */}
      <circle
        cx={VAULT_SCAN_BOX / 2}
        cy={VAULT_SCAN_BOX / 2}
        r={VAULT_SCAN_RING_RADIUS}
        pathLength={1}
        strokeLinecap="butt"
        strokeWidth={9}
        strokeDasharray={1}
        strokeDashoffset={1}
        className={`origin-center -rotate-90 stroke-chart-income opacity-0 transition-[stroke-dashoffset] duration-[380ms] ${EASE_OUT} group-data-[phase=ok]:opacity-100 group-data-[phase=ok]:[stroke-dashoffset:0]`}
      />
      <path
        d={VAULT_SCAN_TICK}
        pathLength={1}
        strokeWidth={10}
        strokeDasharray={1}
        strokeDashoffset={1}
        className={`stroke-chart-income opacity-0 transition-[stroke-dashoffset] delay-[90ms] duration-300 ${EASE_OUT} group-data-[phase=ok]:opacity-100 group-data-[phase=ok]:[stroke-dashoffset:0]`}
      />
    </svg>
  )
}
