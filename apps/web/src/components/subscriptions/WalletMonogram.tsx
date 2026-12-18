/** The item's initial on a frosted square, on a wallet card. */
export function WalletMonogram({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      data-slot="wallet-monogram"
      className="grid size-[2rem] shrink-0 place-items-center rounded-[0.625rem] bg-white/25 text-[0.875rem] font-bold text-white"
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}
