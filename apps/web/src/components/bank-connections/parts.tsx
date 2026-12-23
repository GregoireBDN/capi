import { cn, IconDisc } from '@capi/ui'
import { bankLogoUrl } from './bank-logos'
import type { ConsentLeft } from './connection'

/** The bank's logo on a white tile, or its initial when Capi has none. */
export function BankTile({ name }: { name: string }) {
  const logo = bankLogoUrl(name)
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
      <img src={logo} alt="" className="size-full" />
    </span>
  )
}

/**
 * The days before the bank asks for the user's agreement again, in words: the
 * owner found them unreadable inside a ring (2026-12-23).
 */
export function ConsentDays({
  left,
  large = false,
}: {
  left: ConsentLeft
  large?: boolean
}) {
  return (
    <span
      className={cn(
        'shrink-0 whitespace-nowrap',
        left.soon && 'text-warning-foreground dark:text-warning',
        large ? 'font-figure text-[46px] leading-none' : 'font-semibold',
      )}
    >
      {left.days} {left.days > 1 ? 'jours' : 'jour'}
    </span>
  )
}
