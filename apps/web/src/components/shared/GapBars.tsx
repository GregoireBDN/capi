import { cn, deep, formatWholeEuros } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  PiggyBankIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

const BAR =
  'flex h-11 min-w-max items-center gap-1.5 rounded-xl px-3 font-bold tabular-nums [&_svg]:size-4 max-[360px]:px-2.5 max-[360px]:[&_svg]:hidden'

/**
 * Money in and money out as two bars on one scale, what the shorter one
 * misses a block at its end: the month's and the year's answer (owner,
 * 2026-12-18). Three shades of the app's blue (#1762, no more green against
 * orange): money in full, money out pale as in `FlowBar`, what was saved
 * deep; red only for what was taken from savings.
 */
export function GapBars({
  incomeCents: income,
  expenseCents: expense,
}: {
  incomeCents: number
  expenseCents: number
}) {
  const gap = income - expense
  return (
    <div className="space-y-1.5">
      <Row
        bar={
          <span className={cn(BAR, 'bg-primary text-primary-foreground')}>
            <ArrowDownLeftIcon aria-hidden />
            <span className="sr-only">Revenus </span>
            {formatWholeEuros(income)}
          </span>
        }
        size={income}
        gap={gap < 0 ? -gap : 0}
        good={false}
      />
      <Row
        bar={
          <span className={cn(BAR, 'bg-primary/25 text-foreground')}>
            <ArrowUpRightIcon aria-hidden />
            <span className="sr-only">Dépenses </span>
            {formatWholeEuros(expense)}
          </span>
        }
        size={expense}
        gap={gap > 0 ? gap : 0}
        good
      />
    </div>
  )
}

/** A bar, then the dashed gap that brings it level with the other. */
function Row({
  bar,
  size,
  gap,
  good,
}: {
  bar: ReactNode
  size: number
  gap: number
  good: boolean
}) {
  return (
    <div className="flex gap-1">
      <div className="flex" style={{ flex: `${Math.max(size, 1)} 1 0` }}>
        <div className="flex w-full [&>span]:w-full">{bar}</div>
      </div>
      {gap > 0 && (
        <span
          className={cn(
            BAR,
            'justify-center gap-1 text-white',
            !good && 'bg-destructive',
          )}
          style={{
            flex: `${gap} 1 0`,
            backgroundColor: good ? deep('var(--primary)') : undefined,
          }}
        >
          <PiggyBankIcon aria-hidden />
          <span className="sr-only">
            {good ? 'Épargné ' : 'Pris sur l’épargne '}
          </span>
          {good ? '+' : '−'}
          {formatWholeEuros(gap)}
        </span>
      )}
    </div>
  )
}
