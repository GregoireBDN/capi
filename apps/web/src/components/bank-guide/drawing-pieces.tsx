import type { GuidePiece } from '@capi/shared/bank-guides'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon } from 'lucide-react'

type PieceOf<TKind extends GuidePiece['kind']> = Extract<
  GuidePiece,
  { kind: TKind }
>

/** The ring: Capi's blue, with a rim of paper so it reads on any colour. */
export const RING =
  'outline-primary relative z-1 shadow-[0_0_0_3px_var(--guide-paper)] outline-[2.5px] outline-offset-[3px] outline-solid'

/** The mark before a choice: a round one, or a square one to tick. */
function ChoiceMark({ as, on }: { as: 'radio' | 'check'; on: boolean }) {
  return (
    <span
      className={cn(
        'grid size-[15px] shrink-0 place-items-center border-[1.5px]',
        as === 'radio' ? 'rounded-full' : 'rounded-[3px]',
        on ? 'border-(--guide-accent)' : 'border-foreground/40',
        on && as === 'check' && 'bg-(--guide-accent) text-(--guide-accent-ink)',
      )}
    >
      {on && as === 'radio' && (
        <span className="size-[8px] rounded-full bg-(--guide-accent)" />
      )}
      {on && as === 'check' && (
        <CheckIcon aria-hidden className="size-[11px]" strokeWidth={3} />
      )}
    </span>
  )
}

/** One choice in a column: round marks, or square ones to tick. */
export function Choices({
  piece,
  rings,
}: {
  piece: PieceOf<'choices'>
  rings: (item: number) => boolean
}) {
  return (
    <span className="flex w-fit flex-col gap-[4px]">
      {piece.items.map((item, at) => (
        <span
          key={item}
          className={cn(
            'flex h-[24px] items-center gap-[8px] rounded-[7px] pr-[10px] pl-[4px] text-[12px] font-medium',
            rings(at) && RING,
            rings(at) && 'bg-(--guide-paper)',
          )}
        >
          <ChoiceMark as={piece.as} on={at === piece.chosen} />
          {item}
        </span>
      ))}
    </span>
  )
}

/** An app's bar, along the bottom of the drawn phone. */
export function Tabs({
  piece,
  rings,
}: {
  piece: PieceOf<'tabs'>
  rings: (item: number) => boolean
}) {
  return (
    <span className="border-foreground/10 -mx-[12px] mt-auto -mb-[10px] flex h-[40px] shrink-0 items-center justify-between border-t px-[8px]">
      {piece.items.map((item, at) => (
        <span
          key={item}
          className={cn(
            'rounded-[6px] px-[4px] py-[4px] text-[10px] font-medium',
            rings(at) && RING,
          )}
        >
          {item}
        </span>
      ))}
    </span>
  )
}
