import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@capi/ui/lib/utils'

const DISC = 'grid size-[104px] place-items-center rounded-full'

const SIGN =
  'key-primary z-20 box-content grid place-items-center rounded-full border-(--ring-off)'

/**
 * Capi's disc in front of another one, stuck together, with a blue sign on
 * their joint: the owner's « Pastilles collées » (#1520), wherever Capi is
 * linked to something. The sign sits under the joint, or in the middle of it
 * (`signAt="middle"`, #1526): the two marks then step aside to leave it room. Sizes are in px: the picture is the same on a
 * phone and on a computer. The rings take the surface behind the picture.
 */
export function StuckDiscs({
  other,
  otherClassName = 'card-surface',
  sign,
  signAt = 'foot',
  behind = 'var(--panel)',
}: {
  /** What Capi is linked to: a mark drawn in the second disc. */
  other: ReactNode
  otherClassName?: string
  /** An icon, drawn white on blue. */
  sign: ReactNode
  signAt?: 'foot' | 'middle'
  /** The colour of the surface the picture sits on. */
  behind?: string
}) {
  const middle = signAt === 'middle'
  return (
    <div
      aria-hidden
      className="relative flex flex-col items-center"
      style={{ '--ring-off': behind } as CSSProperties}
    >
      <div className="flex items-center">
        <span
          className={cn(
            DISC,
            'card-surface z-10 box-content border-[5px] border-(--ring-off)',
            middle && '[&>img]:-translate-x-[7px]',
          )}
        >
          <img
            src="/brand/capi-mark.svg"
            alt=""
            className="size-[50px] dark:hidden"
          />
          <img
            src="/brand/capi-mark-clair.svg"
            alt=""
            className="hidden size-[50px] dark:block"
          />
        </span>
        <span
          className={cn(
            DISC,
            'overflow-hidden',
            middle && '[&>*]:translate-x-[7px]',
            middle ? '-ml-[14px]' : '-ml-[26px]',
            otherClassName,
          )}
        >
          {other}
        </span>
      </div>
      <span
        className={cn(
          SIGN,
          middle
            ? 'absolute top-1/2 left-1/2 size-[32px] -translate-1/2 border-4 [&_svg]:size-[17px]'
            : '-mt-[26px] size-[30px] border-4 [&_svg]:size-[18px]',
        )}
      >
        {sign}
      </span>
    </div>
  )
}
