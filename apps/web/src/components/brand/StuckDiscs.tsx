import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@capi/ui/lib/utils'

const DISC = 'grid size-[104px] place-items-center rounded-full'

const SIGN =
  'z-20 box-content grid size-[30px] place-items-center rounded-full border-4 border-(--ring-off) [&_svg]:size-[18px]'

/**
 * Capi's disc in front of another one, stuck together, with a blue sign under
 * their joint: the owner's « Pastilles collées » (#1520), wherever Capi is
 * linked to something. Each mark sits at the centre of its disc; a wide one,
 * a bank's logo, overlaps less so that none of it is hidden (`wide`, #1526).
 * A bank's logo is made for white, so both discs then stay white in the dark
 * theme (the owner, 2026-12-29).
 * Sizes are in px: the picture is the same on a phone and on a computer. The
 * rings take the surface behind the picture.
 */
export function StuckDiscs({
  other,
  otherClassName = 'card-surface',
  sign,
  wide = false,
  behind = 'var(--panel)',
  onColor = false,
}: {
  /** What Capi is linked to: a mark drawn in the second disc. */
  other: ReactNode
  otherClassName?: string
  /** An icon, drawn white on blue. */
  sign: ReactNode
  wide?: boolean
  /** The colour of the surface the picture sits on. */
  behind?: string
  /** On a coloured card: the sign is blue on white. */
  onColor?: boolean
}) {
  return (
    <div
      aria-hidden
      className="flex flex-col items-center"
      style={{ '--ring-off': behind } as CSSProperties}
    >
      <div className="flex items-center">
        <span
          className={cn(
            DISC,
            'z-10 box-content border-[5px] border-(--ring-off)',
            wide ? 'bg-white' : 'card-surface',
          )}
        >
          <img
            src="/brand/capi-mark.svg"
            alt=""
            className={cn('size-[50px]', !wide && 'dark:hidden')}
          />
          {!wide && (
            <img
              src="/brand/capi-mark-clair.svg"
              alt=""
              className="hidden size-[50px] dark:block"
            />
          )}
        </span>
        <span
          className={cn(
            DISC,
            'overflow-hidden',
            wide ? '-ml-[12px]' : '-ml-[26px]',
            otherClassName,
          )}
        >
          {other}
        </span>
      </div>
      <span
        className={cn(
          SIGN,
          wide ? '-mt-[36px]' : '-mt-[26px]',
          onColor ? 'bg-white text-[#2f63e1]' : 'key-primary',
        )}
      >
        {sign}
      </span>
    </div>
  )
}
