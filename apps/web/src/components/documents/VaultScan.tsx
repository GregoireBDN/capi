/**
 * The face scan on the vault's door, as Face ID: four corners and a face,
 * a line sweeping down and up while it checks, all green once it is you.
 * Drawn by `VaultDoor`, whose `data-phase` it follows.
 */
export function VaultScan() {
  return (
    <div className="absolute inset-[44px] opacity-0 transition-opacity duration-200 [transform:translateZ(1px)] group-data-[phase=ok]:opacity-100 group-data-[phase=scanning]:opacity-100">
      <svg viewBox="0 0 152 152" className="size-full overflow-visible">
        <g
          fill="none"
          strokeWidth={7}
          strokeLinecap="round"
          className="stroke-primary transition-[stroke] duration-200 group-data-[phase=ok]:stroke-[#30a46c]"
        >
          <path d="M8 40V22a14 14 0 0 1 14-14h18" />
          <path d="M112 8h18a14 14 0 0 1 14 14v18" />
          <path d="M144 112v18a14 14 0 0 1-14 14h-18" />
          <path d="M40 144H22a14 14 0 0 1-14-14v-18" />
          <g
            strokeWidth={6}
            className="group-data-[phase=scanning]:animate-[vault-breathe_1.1s_ease-in-out_infinite_alternate]"
          >
            <path d="M52 56v10" />
            <path d="M100 56v10" />
            <path d="M76 58v22h-8" />
            <path d="M56 98c12 12 28 12 40 0" />
          </g>
        </g>
      </svg>
      <div className="bg-primary absolute inset-x-[18px] top-[10%] h-[3px] rounded-full opacity-0 shadow-[0_0_14px_4px_color-mix(in_srgb,var(--primary)_55%,transparent)] group-data-[phase=scanning]:animate-[vault-sweep_1.1s_cubic-bezier(0.65,0,0.35,1)_infinite_alternate] group-data-[phase=scanning]:opacity-100" />
    </div>
  )
}
