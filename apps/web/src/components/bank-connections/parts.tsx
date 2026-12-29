import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
import { cn, IconDisc } from '@capi/ui'
import { ClockIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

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
 * On a pale blue card: the bank's logo on a white disc, in both themes (the
 * logos are made for white); without a logo, `icon`.
 */
export function BankDisc({
  name,
  icon: Icon,
}: {
  name: string
  icon: LucideIcon
}) {
  const logo = bankLogo(name)
  return (
    <span
      aria-hidden
      className="grid size-[40px] shrink-0 place-items-center overflow-hidden rounded-full bg-white text-[#2f63e1] shadow-[0_1px_3px_#0f172a26]"
    >
      {logo ? (
        <img
          src={`/banks/${logo}.png`}
          alt=""
          className={logoFillsDisc(logo) ? 'size-full' : 'size-[28px]'}
        />
      ) : (
        <Icon className="size-[20px]" />
      )}
    </span>
  )
}

/**
 * A consent in its last week: what to do, and before when. The owner found
 * days counted down on the card unreadable, ring or figure (2026-12-23).
 */
export function RenewSoon({
  until,
  onBlue = false,
}: {
  until: string
  /** On the pale blue card, where a pale amber turns grey: on white. */
  onBlue?: boolean
}) {
  return (
    <span
      className={cn(
        onBlue ? 'bg-card' : 'bg-warning/20',
        'text-warning-foreground dark:text-warning rounded-control flex min-h-11 items-center gap-2 px-3 py-2 text-[16px] font-semibold [&_svg]:size-4 [&_svg]:shrink-0',
      )}
    >
      <ClockIcon aria-hidden />
      <span className="flex-1 text-left text-balance">
        À renouveler avant le {until}
      </span>
    </span>
  )
}
