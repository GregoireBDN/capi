import { cn } from '@capi/ui'
import { ArrowLeftIcon, UserIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { ContactAvatar } from './ContactAvatar'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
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

const SOLID = {
  theirs: 'bg-emerald-600 dark:bg-emerald-500',
  mine: 'bg-orange-600 dark:bg-orange-500',
}
const HATCH =
  'repeating-linear-gradient(135deg, rgb(255 255 255 / 0.28) 0 6px, transparent 6px 12px)'

/**
 * The refund's head (#1213, the owner's « Face à face », 2026-12-19: a
 * graph, no words): what the person owes in all as a green column over
 * their avatar, what the owner owes as an orange one over his, each as
 * tall as its share; the part of the taller one beyond the other hatched,
 * and between them that gap, the transfer, as the big figure with an arrow
 * towards whoever gets it.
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
  return (
    <section
      aria-label={
        net === 0
          ? 'Rien à rembourser'
          : net > 0
            ? `${name} vous doit ${formatCents(net)}`
            : `Vous devez ${formatCents(-net)} à ${name}`
      }
      className="flex items-end gap-3"
    >
      <Column
        cents={theirs}
        of={top}
        rest={Math.max(net, 0)}
        tone="theirs"
        who={<ContactAvatar name={name} size="sm" />}
      />
      <div className="flex shrink-0 flex-col items-center pb-12 whitespace-nowrap">
        <span
          className={cn(
            'text-[1.7rem] leading-none font-bold tracking-tight tabular-nums',
            net < 0 ? OWE_TONE : OWED_TONE,
          )}
        >
          {shortCents(Math.abs(net))}
        </span>
        {net !== 0 && (
          <ArrowLeftIcon
            aria-hidden
            className={cn(
              'mt-1 size-5',
              net < 0 ? `rotate-180 ${OWE_TONE}` : OWED_TONE,
            )}
          />
        )}
      </div>
      <Column
        cents={mine}
        of={top}
        rest={Math.max(-net, 0)}
        tone="mine"
        who={<MeDisc />}
      />
    </section>
  )
}

function Column({
  cents,
  of,
  rest,
  tone,
  who,
}: {
  cents: number
  of: number
  /** The part beyond the other column, hatched. */
  rest: number
  tone: 'theirs' | 'mine'
  who: ReactNode
}) {
  return (
    <div
      aria-hidden
      className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
    >
      <span
        className={cn(
          'text-sm font-bold whitespace-nowrap tabular-nums',
          tone === 'theirs' ? OWED_TONE : OWE_TONE,
        )}
      >
        {shortCents(cents)}
      </span>
      <div className="flex h-36 w-full items-end">
        <div
          className={cn(
            'flex w-full flex-col overflow-hidden rounded-2xl',
            SOLID[tone],
          )}
          style={{ height: `${Math.max((cents / of) * 100, 4)}%` }}
        >
          {rest > 0 && (
            <span
              className="block w-full"
              style={{
                height: `${(rest / cents) * 100}%`,
                backgroundImage: HATCH,
              }}
            />
          )}
        </div>
      </div>
      {who}
    </div>
  )
}

/** « Vous »: the owner's disc beside the person's. */
function MeDisc() {
  return (
    <span className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-full [&_svg]:size-3.5">
      <UserIcon />
    </span>
  )
}
