import { cn } from '@capi/ui'
import { UserIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { initialsOf } from './ContactAvatar'
import { shortCents } from './DebtArrows'
import { formatCents } from '#/lib/money'
import type { TransferRecap } from './transfer-recap'

/** The refund in three parts, signed for the owner (+ they owe him). */
export interface RefundParts {
  before: number
  month: number
  coming: number
  /** The last ticked charge's day, `YYYY-MM-DD`. */
  dueOn: string | null
}

export function refundParts(recap: TransferRecap): RefundParts {
  return {
    before: recap.beforeCents,
    month: recap.netCents - recap.beforeCents - recap.tickedCents,
    coming: recap.tickedCents,
    dueOn:
      recap.ticked
        .map((line) => line.date)
        .sort()
        .at(-1) ?? null,
  }
}

/** What each owes the other over the whole refund, positive cents. */
export function refundSides(recap: TransferRecap): {
  theirs: number
  mine: number
} {
  const before = (sign: 1 | -1) =>
    recap.before
      .filter((line) => line.sign === sign)
      .reduce((sum, line) => sum + line.cents, 0)
  return {
    theirs:
      before(1) + recap.theirsCents + recap.myPaymentsCents + recap.tickedCents,
    mine: before(-1) + recap.mineCents + recap.theirPaymentsCents,
  }
}

/**
 * The refund's head (#1213, the owner's « Barres qui s'annulent » in
 * « Encre », 2026-12-19, one hue: « Bleu Capi »): the transfer as the big
 * figure in ink; under it one grey bar each, as long as what each owes the
 * other, the person's disc and the owner's before them; only the longer
 * one's part beyond the other in the app's blue with its sum. Who pays
 * whom is a pill beside the figure (the owner's « Pastille »): their
 * disc, a thin arrow, the other's.
 */
export function RefundFigure({
  name,
  recap,
}: {
  name: string
  recap: TransferRecap
}) {
  const { theirs, mine } = refundSides(recap)
  const net = recap.netCents
  const top = Math.max(theirs, mine, 1)
  const them = <Disc>{initialsOf(name)}</Disc>
  const you = (
    <Disc me>
      <UserIcon />
    </Disc>
  )
  return (
    <section
      aria-label={
        net === 0
          ? 'Rien à rembourser'
          : net > 0
            ? `${name} vous doit ${formatCents(net)}`
            : `Vous devez ${formatCents(-net)} à ${name}`
      }
      className="space-y-4"
    >
      <div aria-hidden className="flex items-center justify-between gap-3">
        <span className="text-[2.2rem] leading-none font-bold tracking-tight tabular-nums">
          {shortCents(Math.abs(net))}
        </span>
        {net !== 0 && (
          <span className="card-surface flex items-center gap-1 rounded-full p-1 pr-2">
            {net > 0 ? them : you}
            <FlowArrow />
            {net > 0 ? you : them}
          </span>
        )}
      </div>
      <div aria-hidden className="flex gap-2.5">
        <div className="flex flex-col gap-2">
          {them}
          {you}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Bar cents={theirs} of={top} rest={Math.max(net, 0)} />
          <Bar cents={mine} of={top} rest={Math.max(-net, 0)} />
        </div>
      </div>
    </section>
  )
}

/** A person's disc, in the app's blue: pale for them, solid for the owner. */
function Disc({ me = false, children }: { me?: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        'grid size-6 shrink-0 place-items-center rounded-full text-[0.55rem] font-bold [&_svg]:size-3.5',
        me
          ? 'bg-primary text-primary-foreground'
          : 'bg-primary/15 text-primary',
      )}
    >
      {children}
    </span>
  )
}

/**
 * One side: a grey bar as long as what it owes, its sum at the start; the
 * part beyond the other side (`rest`) in blue with its sum.
 */
function Bar({ cents, of, rest }: { cents: number; of: number; rest: number }) {
  return (
    <div
      className="bg-foreground/10 flex h-6 min-w-[4.5rem] overflow-hidden rounded-[9px] text-xs font-semibold whitespace-nowrap tabular-nums"
      style={{ width: `${Math.max((cents / of) * 100, 1)}%` }}
    >
      <span className="flex min-w-0 flex-1 items-center px-2.5">
        {shortCents(cents)}
      </span>
      {rest > 0 && (
        <span
          className="bg-primary text-primary-foreground grid place-items-center px-2 font-bold"
          style={{ width: `${(rest / cents) * 100}%` }}
        >
          {shortCents(rest)}
        </span>
      )}
    </div>
  )
}

/** A thin arrow, muted: who pays whom, no words. */
function FlowArrow() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 22 10"
      className="text-muted-foreground h-2.5 w-[22px]"
    >
      <path
        d="M1 5h18M15 1l4 4-4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
