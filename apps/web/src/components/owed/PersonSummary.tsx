import { AnswerFigure, Button, cn } from '@capi/ui'
import { ArrowLeftRightIcon, CheckIcon, HandCoinsIcon } from 'lucide-react'
import type { ContactOwedDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'
import { useOffset } from './OffsetOffer'
import { OwedTalkBar } from './OwedTalkBar'
import { Settled, paidAhead } from './PaidAhead'
import { comingOutTotal, comingTotal } from './coming'
import { RepaymentRequest } from './RepaymentRequest'

/**
 * The top of a person's page, on the page with no card (#1179, the owner's
 * « B · Grand chiffre + barre », like Budget and Opérations in E): who
 * owes whom as the big figure, what it comes to with their charges still
 * to come (« au 31 déc. »), both ways in one talk bar with what comes
 * later light beside what is owed today (#1175), then « Compenser » and « Régler d'avance » side by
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
  const comingOut = comingOutTotal(data.sharedItems)
  const ahead = paidAhead(expected)
  if (owedToMeCents === 0 && iOweCents === 0 && !coming && !comingOut) {
    return (
      <section aria-label="Où vous en êtes" className="space-y-3">
        <Settled name={name} ahead={ahead} coming={false} />
      </section>
    )
  }
  const net = owedToMeCents - iOweCents
  // Said the way the label says it: what they owe, or what he owes.
  const atEnd =
    (net + (coming?.cents ?? 0) - (comingOut?.cents ?? 0)) * (net < 0 ? -1 : 1)
  const endDate = [coming?.date, comingOut?.date].filter(Boolean).sort().at(-1)
  const offer = data.offer
  return (
    <AnswerFigure
      data-slot="person-summary"
      label={net < 0 ? `Vous devez à ${name}` : `${name} vous doit`}
      value={formatCents(Math.abs(net))}
      tone={net > 0 ? 'good' : 'neutral'}
      aside={endDate && <AtMonthEnd date={endDate} cents={atEnd} />}
    >
      <OwedTalkBar
        name={name}
        owedToMeCents={owedToMeCents}
        iOweCents={iOweCents}
        comingIn={coming}
        comingOut={comingOut}
      />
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
 * « Compenser » when it goes both ways, then « Voir le remboursement » (#1213) whenever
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
          Voir le remboursement
        </Button>
      }
    </div>
  )
}
