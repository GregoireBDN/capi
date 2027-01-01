import { DONE_COLUMN_TINT } from '@capi/shared/statement-preview'
import { cn } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AccountDto, ImportDetailDto } from '#/api'
import { AccountHead } from './StatementHero'

/** A column's height, in percent of the card: a foot always seen, its share. */
const COLUMN = { foot: 16, grows: 54 }

/** As large as its digits leave room for. */
function figureSize(digits: number): string {
  if (digits <= 2)
    return 'text-[190px] max-[350px]:text-[120px] sm:text-[240px]'
  if (digits === 3)
    return 'text-[160px] max-[350px]:text-[120px] sm:text-[240px]'
  return 'text-[120px] max-[350px]:text-[94px] sm:text-[200px]'
}

/**
 * The full blue card of a statement added (the owner's « La grande carte
 * bleue », 2027-01-01): the pale card of the page before gone all blue, its
 * columns rising behind the count. On a computer they stand on its right.
 */
export function DoneCard({
  detail,
  account,
  columns,
  count,
  words,
  details,
  action,
}: {
  detail: ImportDetailDto
  account?: AccountDto
  /** How full each week of the file was, 0 to 1. */
  columns: readonly number[]
  count: number
  /** « opérations ajoutées » */
  words: string
  /** « 18 y étaient déjà », empty when there is nothing to say. */
  details: string
  /** The card's one key. */
  action: ReactNode
}) {
  return (
    <div className="welcome">
      <section
        aria-label="Résumé"
        title={detail.fileName}
        className="welcome-blue relative isolate flex min-h-[440px] flex-col overflow-hidden rounded-[1.4rem] bg-(--w-blue) p-[18px] max-[350px]:min-h-[330px] max-[350px]:p-[14px] sm:min-h-[460px] sm:p-[26px]"
      >
        <Columns shares={columns} />
        <div className="flex items-center gap-3">
          <AccountHead detail={detail} account={account} />
          <span
            aria-hidden
            className="done-tick bg-primary text-primary-foreground grid size-[44px] shrink-0 place-items-center rounded-full"
          >
            <CheckIcon className="size-[25px]" strokeWidth={3} />
          </span>
        </div>
        <h2 className="mt-[18px]">
          <span
            className={cn(
              'font-figure -ml-[0.015em] block leading-[0.95]',
              figureSize(String(count).length),
            )}
          >
            {count}
          </span>{' '}
          <span className="block text-[28px] leading-tight font-semibold tracking-tight max-[350px]:text-[24px] sm:text-[34px]">
            {words}
          </span>
        </h2>
        {details && (
          <p className="text-muted-foreground mt-1 text-sm">{details}</p>
        )}
        <div className="mt-auto pt-[22px] [&>*]:min-h-[54px] [&>*]:w-full [&>*]:rounded-full [&>*]:font-semibold sm:[&>*]:w-auto sm:[&>*]:px-10">
          {action}
        </div>
      </section>
    </div>
  )
}

function Columns({ shares }: { shares: readonly number[] }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-[18px] inset-y-0 -z-10 flex items-end gap-2.5 sm:left-1/2 sm:right-[26px] sm:gap-4"
    >
      {shares.map((share, index) => (
        <span
          key={index}
          className="done-column flex-1 rounded-t-[14px]"
          style={{
            height: `${COLUMN.foot + share * COLUMN.grows}%`,
            background: `color-mix(in oklab, var(--w-on) ${DONE_COLUMN_TINT}%, transparent)`,
            animationDelay: `${index * 60}ms`,
          }}
        />
      ))}
    </div>
  )
}
