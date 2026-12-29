import { cn } from '@capi/ui/lib/utils'
import { MinusIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import type { AmountSign } from '@capi/shared/amounts'

/** Its width and what parts it from the figure, in px. */
export const SIGN_ROOM = 58 + 8
const MOTION =
  'duration-600 ease-[cubic-bezier(0.3,1.22,0.5,1)] motion-reduce:transition-none'

/** The sign that waits, the one in effect. */
const LOOK = [
  'text-muted-foreground bg-[color-mix(in_srgb,var(--foreground)_8%,var(--card))]',
  'bg-primary text-primary-foreground shadow-sm',
] as const
const CARD_LOOK = ['bg-white/25 text-white', 'bg-white shadow-sm'] as const

/** Where each sits before any turn, and how much further out it waits. */
const SIGNS = [
  {
    own: 'in',
    Icon: PlusIcon,
    place: 'translate-x-[8px] translate-y-[11.5px]',
    waiting: 'translate-x-[4px] translate-y-[3px]',
  },
  {
    own: 'out',
    Icon: MinusIcon,
    place: '-translate-x-[8px] -translate-y-[11.5px]',
    waiting: '-translate-x-[4px] -translate-y-[3px]',
  },
] as const

/**
 * The sign of a balance, which may be below zero (#1635): the one in effect on
 * a blue disc against the figure, the other small and grey behind it, up and
 * to the left. A click and they trade places, half a turn around each other;
 * a second click goes on to the first. `cardInk`: on a card of that colour,
 * smaller, its disc white. The app's `SignSwitch`.
 */
export function SignSwitch({
  sign,
  onTurn,
  cardInk,
}: {
  sign: AmountSign
  onTurn: (sign: AmountSign) => void
  cardInk?: string
}) {
  const turn = useHalfTurns(sign) * 180
  const other = sign === 'out' ? 'in' : 'out'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={sign === 'out'}
      aria-label="À découvert"
      onClick={() => onTurn(other)}
      className={cn(
        'relative shrink-0 cursor-pointer touch-manipulation rounded-[28px] outline-none select-none focus-visible:ring-[3px]',
        cardInk
          ? 'h-[67px] w-[46px] focus-visible:ring-white/70'
          : 'focus-visible:ring-ring/50 h-[84px] w-[58px]',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute top-0 left-0 h-[84px] w-[58px] origin-top-left',
          cardInk && 'scale-80',
        )}
      >
        <span
          className={cn(
            'absolute top-0 left-0 h-[61px] w-[54px] transition-[rotate]',
            MOTION,
          )}
          style={{ rotate: `${turn}deg` }}
        >
          {SIGNS.map(({ own, Icon, place, waiting }) => (
            <span
              key={own}
              className={cn(
                'absolute top-[7.5px] left-[4px] size-[46px]',
                place,
                own === sign && 'z-1',
              )}
            >
              <span
                // Turned back as much: the signs stay upright.
                style={{
                  rotate: `${-turn}deg`,
                  color: own === sign ? cardInk : undefined,
                }}
                className={cn(
                  'grid size-full place-items-center rounded-full transition-[rotate,scale,translate,background-color,color] [transition-duration:600ms,600ms,600ms,220ms,220ms]! [&>svg]:size-[23px] [&>svg]:stroke-[2.8]',
                  MOTION,
                  own !== sign && cn('scale-66', waiting),
                  cardInk ? CARD_LOOK[+(own === sign)] : LOOK[+(own === sign)],
                )}
              >
                <Icon />
              </span>
            </span>
          ))}
        </span>
      </span>
    </button>
  )
}

/** Half turns made so far: always the same way round, whoever turns it. */
function useHalfTurns(sign: AmountSign): number {
  const [turned, setTurned] = useState({
    sign,
    halves: sign === 'out' ? 1 : 0,
  })
  if (turned.sign !== sign) setTurned({ sign, halves: turned.halves + 1 })
  return turned.halves
}
