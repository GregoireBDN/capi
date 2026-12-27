import { bankLogo } from '@capi/shared/bank-logos'
import { IconDisc } from '@capi/ui'
import { ClockIcon } from 'lucide-react'

/** The bank's logo on a white tile, or its initial when Capi has none. */
export function BankTile({ name }: { name: string }) {
  const logo = bankLogo(name)
  if (!logo) {
    return (
      <IconDisc color="var(--primary)" size="lg" shape="tile" monogram={name} />
    )
  }
  return (
    <span
      aria-hidden
      className="border-border grid size-[40px] shrink-0 place-items-center overflow-hidden rounded-[12px] border bg-white"
    >
      <img src={`/banks/${logo}.png`} alt="" className="size-full" />
    </span>
  )
}

/**
 * A consent in its last week: what to do, and before when. The owner found
 * days counted down on the card unreadable, ring or figure (2026-12-23).
 */
export function RenewSoon({ until }: { until: string }) {
  return (
    <span className="bg-warning/20 text-warning-foreground dark:text-warning rounded-control flex min-h-11 items-center gap-2 px-3 py-2 text-[16px] font-semibold [&_svg]:size-4 [&_svg]:shrink-0">
      <ClockIcon aria-hidden />
      <span className="flex-1 text-left text-balance">
        À renouveler avant le {until}
      </span>
    </span>
  )
}
