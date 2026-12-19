import { cn } from '@capi/ui'
import { UserIcon } from 'lucide-react'
import { ContactAvatar } from './ContactAvatar'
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
 * « Encre », 2026-12-19: sober, « trop de vert, trop d'orange »): the
 * transfer as the big figure in ink beside who pays whom (a pill, their
 * avatar, a thin arrow, the owner's); under it one grey bar each, as long
 * as what each owes the other, and only the longer one's part beyond the
 * other in colour, the transfer, green to the owner, orange from him.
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
  const them = <ContactAvatar name={name} size="sm" />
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
            {net > 0 ? them : <MeDisc />}
            <FlowArrow />
            {net > 0 ? <MeDisc /> : them}
          </span>
        )}
      </div>
      <div
        aria-hidden
        className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-2"
      >
        {them}
        <Bar cents={theirs} of={top} rest={Math.max(net, 0)} tone={OWED_FILL} />
        <MeDisc />
        <Bar cents={mine} of={top} rest={Math.max(-net, 0)} tone={OWE_FILL} />
      </div>
    </section>
  )
}

const OWED_FILL =
  'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-emerald-950'
const OWE_FILL =
  'bg-orange-600 text-white dark:bg-orange-500 dark:text-orange-950'

/**
 * One side: a grey bar as long as what it owes, its sum at the start; the
 * part beyond the other side (`rest`) in colour with its sum.
 */
function Bar({
  cents,
  of,
  rest,
  tone,
}: {
  cents: number
  of: number
  rest: number
  tone: string
}) {
  return (
    <div
      className="bg-foreground/12 flex h-6 min-w-[4.5rem] overflow-hidden rounded-[9px] text-xs font-semibold whitespace-nowrap tabular-nums"
      style={{ width: `${Math.max((cents / of) * 100, 1)}%` }}
    >
      <span className="flex min-w-0 flex-1 items-center px-2.5">
        {shortCents(cents)}
      </span>
      {rest > 0 && (
        <span
          className={cn('grid place-items-center px-2 font-bold', tone)}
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

/** « Vous »: the owner's disc beside the person's. */
function MeDisc() {
  return (
    <span className="bg-primary text-primary-foreground grid size-7 shrink-0 place-items-center rounded-full [&_svg]:size-3.5">
      <UserIcon />
    </span>
  )
}
