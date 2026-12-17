import { AnswerFigure, Button, cn } from '@capi/ui'
import { ArrowLeftRightIcon, CheckIcon, HandCoinsIcon } from 'lucide-react'
import type { ContactOwedDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'
import { useOffset } from './OffsetOffer'
import { OwedTalkBar } from './OwedTalkBar'
import { ComingRow } from './ComingRow'
import { Settled, paidAhead, toCome } from './PaidAhead'
import { RepaymentRequest } from './RepaymentRequest'

/**
 * What is still to come from them this month (#1175): the sum of their
 * charges not booked nor paid ahead, and the day of the last one.
 */
export function comingTotal(
  expected: ContactOwedDto['expected'],
): { cents: number; date: string } | null {
  const charges = toCome(expected)
  if (charges.length === 0) return null
  return {
    cents: charges.reduce(
      (sum, item) => sum + item.expectedCents - item.receivedCents,
      0,
    ),
    date: charges
      .map((item) => item.date)
      .sort()
      .at(-1) as string,
  }
}

/**
 * The top of a person's page, on the page with no card (#1179, the owner's
 * « B · Grand chiffre + barre », like Budget and Opérations in E): who
 * owes whom as the big figure, what it comes to with their charges still
 * to come (« au 31 déc. »), both ways in one talk bar, the charges to
 * come in a row of their own under it (#1175, « C · Ligne avec les
 * icônes »), then « Compenser » and « Régler d'avance » side by
 * side. Nothing open and nothing to come: « Tout est réglé ».
 */
export function PersonSummary({
  data,
  onPayAhead,
}: {
  data: ContactOwedDto
  onPayAhead: () => void
}) {
  const { contact, expected } = data
  const { name, owedToMeCents, iOweCents } = contact
  const offset = useOffset()
  const coming = comingTotal(expected)
  const ahead = paidAhead(expected)
  if (owedToMeCents === 0 && iOweCents === 0 && !coming) {
    return (
      <section aria-label="Où vous en êtes" className="space-y-3">
        <Settled name={name} ahead={ahead} coming={false} />
      </section>
    )
  }
  const net = owedToMeCents - iOweCents
  // Said the way the label says it: what they owe, or what he owes.
  const atEnd = (net + (coming?.cents ?? 0)) * (net < 0 ? -1 : 1)
  const offer = data.offer
  return (
    <AnswerFigure
      data-slot="person-summary"
      label={net < 0 ? `Vous devez à ${name}` : `${name} vous doit`}
      value={formatCents(Math.abs(net))}
      tone={net > 0 ? 'good' : 'neutral'}
      aside={coming && <AtMonthEnd date={coming.date} cents={atEnd} />}
    >
      <OwedTalkBar
        name={name}
        owedToMeCents={owedToMeCents}
        iOweCents={iOweCents}
      />
      <ComingRow charges={toCome(expected)} onOpen={onPayAhead} />
      {ahead && (
        <p
          className={cn(
            'flex items-center justify-center gap-1 text-sm',
            OWED_TONE,
          )}
        >
          <CheckIcon aria-hidden className="size-4" />
          <span className="font-semibold tabular-nums">
            {shortCents(ahead.cents)}
          </span>
          réglé d’avance
        </p>
      )}
      <Actions
        offer={offer}
        onOffset={() => offer && offset.mutate(offer)}
        offsetting={offset.isPending}
        onPayAhead={onPayAhead}
      />
      <RepaymentRequest contact={contact} />
    </AnswerFigure>
  )
}

/** « au 31 déc. » and what it will come to, beside the figure. */
function AtMonthEnd({ date, cents }: { date: string; cents: number }) {
  return (
    <p className="text-muted-foreground text-right text-[0.75rem] leading-snug">
      au {shortDay(date)}
      <span className="text-foreground block text-base font-bold whitespace-nowrap tabular-nums">
        {cents < 0 && '−'}
        {shortCents(Math.abs(cents))}
      </span>
    </p>
  )
}

/**
 * « Compenser » when it goes both ways, then « Le virement » whenever
 * anything is open or to come (#1178: its sheet picks the charges to settle
 * ahead and nets both ways): side by side where they fit, the first one
 * primary.
 */
function Actions({
  offer,
  onOffset,
  offsetting,
  onPayAhead,
}: {
  offer: ContactOwedDto['offer']
  onOffset: () => void
  offsetting: boolean
  onPayAhead: () => void
}) {
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {offer && (
        <Button
          type="button"
          className="min-w-[11rem] flex-1 whitespace-nowrap"
          iconStart={<ArrowLeftRightIcon />}
          loading={offsetting}
          onClick={onOffset}
        >
          Compenser
        </Button>
      )}
      {
        <Button
          type="button"
          variant={offer ? 'secondary' : 'primary'}
          className="min-w-[11rem] flex-1 whitespace-nowrap"
          iconStart={<HandCoinsIcon />}
          onClick={onPayAhead}
        >
          Le virement
        </Button>
      }
    </div>
  )
}
