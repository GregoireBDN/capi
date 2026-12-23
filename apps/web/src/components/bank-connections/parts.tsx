import { cn, IconDisc, RingFigure } from '@capi/ui'
import type { ConsentLeft } from './connection'

/** The bank's initial on its tile. */
export function BankTile({ name }: { name: string }) {
  return (
    <IconDisc color="var(--primary)" size="lg" shape="tile" monogram={name} />
  )
}

/** The days before the bank asks for the user's agreement again. */
export function ConsentRing({
  left,
  large = false,
}: {
  left: ConsentLeft
  large?: boolean
}) {
  return (
    <RingFigure
      value={left.share}
      name="Accord de la banque"
      tone={left.soon ? 'warning' : 'neutral'}
      className={large ? 'size-[128px]' : 'size-[64px]'}
      label={
        <span className="text-foreground grid justify-items-center leading-none">
          <span className={large ? 'font-figure text-[46px]' : 'text-[17px]'}>
            {left.days}
          </span>
          <span
            className={cn(
              'text-muted-foreground font-normal',
              large ? 'text-[14px]' : 'text-[11px]',
            )}
          >
            {left.days > 1 ? 'jours' : 'jour'}
          </span>
        </span>
      }
    />
  )
}
