import { formatWholeEuros } from '@capi/shared/money'
import {
  balanceWords,
  COMPARISON_FILLS,
  columnMonth,
  tileLetters,
} from '@capi/shared/source-comparison'
import { cn, IconDisc } from '@capi/ui'
import { CheckIcon, ScaleIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ComparedMonthDto } from '#/api'

const PRESSED =
  'focus-visible:ring-ring/50 text-left outline-none focus-visible:ring-[3px] active:scale-[0.98] motion-safe:transition-transform'

/**
 * One kind of operations that differ, as a coloured tile (the owner's
 * « Tuiles de couleur », #1526): its icon, the first letters of who is in it
 * on white discs, its name and how many. A tap opens the list.
 */
export function DifferenceTile({
  fill,
  icon,
  title,
  names,
  onOpen,
}: {
  fill: 'added' | 'check'
  icon: ReactNode
  title: string
  /** Who each operation is with: as many as the tile counts. */
  names: readonly string[]
  onOpen: () => void
}) {
  const { from, to, ink } = COMPARISON_FILLS[fill]
  return (
    <button
      type="button"
      aria-label={`${title}, ${names.length}`}
      onClick={onOpen}
      className={cn(PRESSED, 'min-w-0 flex-1 rounded-[1.25rem] p-3')}
      style={{
        color: ink,
        background: `linear-gradient(150deg, ${from}, ${to})`,
        boxShadow: `0 0.7rem 1.3rem -0.9rem ${from}`,
      }}
    >
      <span className="flex items-center justify-between gap-1">
        <span className="grid size-[38px] shrink-0 place-items-center rounded-[12px] bg-white/25 [&_svg]:size-[20px]">
          {icon}
        </span>
        <span className="flex">
          {tileLetters(names).map((letter, i) => (
            <span
              key={letter}
              className={cn(
                'grid size-[34px] place-items-center rounded-full bg-white text-[14px] leading-none font-bold',
                i > 0 && '-ml-[9px]',
                i > 1 && 'max-[350px]:hidden',
              )}
              style={{
                color: fill === 'added' ? from : ink,
                boxShadow: `0 0 0 2.5px ${from}`,
                zIndex: 3 - i,
              }}
            >
              {letter}
            </span>
          ))}
        </span>
      </span>
      <span className="mt-2.5 flex flex-wrap items-baseline gap-x-2 leading-none font-semibold max-[350px]:gap-x-1.5 max-[350px]:text-[14px]">
        <span className="font-figure text-[46px] leading-none">
          {names.length}
        </span>
        <span className="whitespace-nowrap">{title}</span>
      </span>
    </button>
  )
}

/** A month's balance in a pill: a ✓ when it agrees, else how far it is. */
function BalancePill({ gapCents }: { gapCents: number }) {
  if (gapCents === 0)
    return (
      <span className="key-primary grid h-[30px] w-full place-items-center rounded-full">
        <CheckIcon className="size-[17px]" strokeWidth={3.2} />
      </span>
    )
  return (
    <span className="text-foreground grid h-[30px] min-w-full place-items-center rounded-full bg-[color-mix(in_oklab,var(--chart-warning)_30%,var(--card))] px-1 text-[13px] font-bold whitespace-nowrap">
      {formatWholeEuros(Math.abs(gapCents))}
    </span>
  )
}

/** « Solde »: a pill per month whose balance is known; a tap says it in full. */
export function BalanceTile({
  months,
  words,
  onOpen,
}: {
  months: readonly ComparedMonthDto[]
  /** « Juste » or « 2 écarts ». */
  words: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      aria-label={`Solde, ${words}`}
      onClick={onOpen}
      className={cn(
        PRESSED,
        'card-surface flex w-full items-center gap-3 rounded-[1.25rem] px-3 py-2.5 max-[350px]:gap-1.5 max-[350px]:px-2.5',
      )}
    >
      <IconDisc color="var(--primary)" tone="tint" size="lg">
        <ScaleIcon />
      </IconDisc>
      <span className="font-medium whitespace-nowrap max-[350px]:text-[17px]">
        Solde
      </span>
      <span className="ml-auto flex gap-1.5 max-[350px]:gap-1">
        {[...months].reverse().map(({ month, balanceGapCents }) => (
          <span
            key={month}
            title={balanceWords(balanceGapCents ?? 0)}
            className="flex min-w-[48px] flex-col items-center gap-1 max-[350px]:min-w-[36px]"
          >
            <BalancePill gapCents={balanceGapCents ?? 0} />
            <span className="text-muted-foreground text-[12px]">
              {columnMonth(month)}
            </span>
          </span>
        ))}
      </span>
    </button>
  )
}
