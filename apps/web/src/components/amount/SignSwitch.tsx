import { cn } from '@capi/ui/lib/utils'
import { MinusIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import type { AmountSign } from '@capi/shared/amounts'

/** Same spring for the switch and the figure's « − ». */
export const SIGN_MOTION =
  'duration-600 ease-[cubic-bezier(0.3,1.22,0.5,1)] motion-reduce:transition-none'

/** Where each sits before any turn, and how much further out it waits. */
const SIGNS = [
  {
    own: 'in',
    Icon: PlusIcon,
    place: '-translate-x-[5px] translate-y-[13px]',
    waiting: '-translate-x-[5px] translate-y-[3px]',
  },
  {
    own: 'out',
    Icon: MinusIcon,
    place: 'translate-x-[5px] -translate-y-[13px]',
    waiting: 'translate-x-[5px] -translate-y-[3px]',
  },
] as const

/**
 * One key beside a balance, which may be below zero (#1635): the sign in
 * effect on a blue disc in front, the other small and grey behind it. A click
 * and they trade places, half a turn around each other; a second click goes on
 * to the first. A phone's decimal pad has no minus. The app's `SignSwitch`.
 */
export function SignSwitch({
  sign,
  onTurn,
}: {
  sign: AmountSign
  onTurn: (sign: AmountSign) => void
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
      className="focus-visible:ring-ring/50 relative h-[84px] w-[56px] shrink-0 cursor-pointer touch-manipulation rounded-[28px] outline-none select-none focus-visible:ring-[3px]"
    >
      <span
        aria-hidden
        className={cn('absolute inset-0 transition-[rotate]', SIGN_MOTION)}
        style={{ rotate: `${turn}deg` }}
      >
        {SIGNS.map(({ own, Icon, place, waiting }) => (
          <span
            key={own}
            className={cn(
              'absolute top-[19px] left-[5px] size-[46px]',
              place,
              own === sign && 'z-1',
            )}
          >
            <span
              // Turned back as much: the signs stay upright.
              style={{ rotate: `${-turn}deg` }}
              className={cn(
                'grid size-full place-items-center rounded-full transition-[rotate,scale,translate,background-color,color] [transition-duration:600ms,600ms,600ms,220ms,220ms]! [&>svg]:size-[23px] [&>svg]:stroke-[2.8]',
                SIGN_MOTION,
                own === sign
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : cn(
                      'text-muted-foreground scale-66 bg-[color-mix(in_srgb,var(--foreground)_8%,var(--card))]',
                      waiting,
                    ),
              )}
            >
              <Icon />
            </span>
          </span>
        ))}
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
