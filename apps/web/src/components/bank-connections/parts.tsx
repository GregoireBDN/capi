import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
import { IconDisc, Picture } from '@capi/ui'
import { ClockIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/**
 * The bank's logo on a white tile, or its initial when Capi has none or
 * the logo does not come.
 */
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
      <Picture
        src={`/banks/${logo}.png`}
        className="size-full"
        fallback={
          <IconDisc
            color="var(--primary)"
            monogram={name}
            className="size-full rounded-none text-[16px]"
          />
        }
      />
    </span>
  )
}

/**
 * The bank's logo on a white disc, in both themes (the
 * logos are made for white); without a logo, `icon`.
 */
export function BankDisc({
  name,
  icon: Icon,
  size = 40,
}: {
  name: string
  icon: LucideIcon
  /** In px. */
  size?: number
}) {
  const logo = bankLogo(name)
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-white text-[#2f63e1] shadow-[0_1px_3px_#0f172a26]"
      style={{ width: size, height: size }}
    >
      {logo ? (
        <Picture
          src={`/banks/${logo}.png`}
          className={logoFillsDisc(logo) ? 'size-full' : 'size-[70%]'}
          fallback={<Icon className="size-1/2" />}
        />
      ) : (
        <Icon className="size-1/2" />
      )}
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
