import { cn, IconDisc } from '@capi/ui'
import type { ConsentLeft } from './connection'

/** The bank's initial on its tile. */
export function BankTile({ name }: { name: string }) {
  return (
    <IconDisc color="var(--primary)" size="lg" shape="tile" monogram={name} />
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
