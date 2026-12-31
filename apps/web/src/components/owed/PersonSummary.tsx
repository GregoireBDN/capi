import { AnswerFigure, Button, deep } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  CheckIcon,
  HandCoinsIcon,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { ContactOwedDto } from '#/api/types.gen'
import { SliceBar } from '#/components/amount'
import { shortCents } from './DebtArrows'
import { shortDay } from './format'
import { payAheadQuery } from './PayAheadSheet'
import { RepaymentRequest } from './RepaymentRequest'
import { currentMonth } from '@capi/shared/calendar'
import { paidAhead } from '@capi/shared/owed'
import {
  comingLines,
  comingWhen,
  defaultTicks,
  refundSlices,
  transferRecap,
  wayWords,
} from '@capi/shared/transfer-recap'

/**
 * The top of a person's page (the owner's « Sans carte », 2026-12-30, after
 * he found the blue card of #1213 « trop extravagante »): the screen's
 * `AnswerFigure` on the page, the refund's own total
 * (the charges to come included), a thick bar saying what is open
 * today and what is to come and when, then « Voir le
 * remboursement ». No « Compenser »: the refund nets everything (#1230).
 * Nothing open and nothing to come: « Tout est déjà payé »; what she sent
 * ahead reads « 30 € déjà avancé ».
 */
export function PersonSummary({
  data,
  onPayAhead,
}: {
  data: ContactOwedDto
  onPayAhead: () => void
}) {
  const { contact, expected } = data
  const { name } = contact
  const refund = useRefund(data)
  const ahead = paidAhead(expected)
  const settled = refund.net === 0 && refund.when === null
  const net = refund.net
  return (
    <div className="space-y-3">
      {settled ? (
        <section
          data-slot="person-summary"
          aria-label="Où vous en êtes"
          className="flex items-center gap-2.5 px-1 text-[1.1rem] font-bold"
        >
          <span className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-full">
            <CheckIcon aria-hidden className="size-5" strokeWidth={3} />
          </span>
          Tout est déjà payé
        </section>
      ) : (
        <AnswerFigure
          data-slot="person-summary"
          aria-label={coverLabel(name, net)}
          className="space-y-[10px] [&>:first-child]:px-1"
          value={shortCents(Math.abs(net))}
          exact
        >
          <Made refund={refund} />
          {ahead && (
            <p className="bg-muted flex w-fit max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium [&_svg]:size-4 [&_svg]:shrink-0">
              <CheckIcon aria-hidden />
              <span className="truncate">
                {shortCents(ahead.cents)} déjà avancé
              </span>
            </p>
          )}
          <Button
            className="mt-[6px] w-full"
            iconStart={<HandCoinsIcon />}
            onClick={onPayAhead}
          >
            Voir le remboursement
          </Button>
        </AnswerFigure>
      )}
      <RepaymentRequest contact={contact} />
    </div>
  )
}

/** « Vous doit », under the person's name in the page's header. */
export function PersonWay({ data }: { data: ContactOwedDto }) {
  return wayWords(useRefund(data))
}

/**
 * What the figure is made of, in one thick bar with its amounts inside (the
 * owner's « une barre un peu épaisse », 2026-12-31): what is open today,
 * then the charges to come, pale, with their day.
 */
function Made({ refund }: { refund: Refund }) {
  const slices = refundSlices(refund.net, refund.coming, {
    text: shortCents,
    when: refund.when,
  })
  if (slices.length === 0) return null
  return (
    <div data-slot="person-summary-made">
      <SliceBar
        row
        slices={slices}
        color="var(--primary)"
        oweColor={deep('var(--primary)')}
        mark={({ owe }) => <Way owe={owe} />}
        label={slices.map(({ text }) => text).join(', ')}
      />
    </div>
  )
}

/**
 * Which way a part of the figure goes (the owner's « Une flèche »,
 * 2026-12-31): ↙ it comes in, ↗ it goes to them.
 */
function Way({ owe }: { owe?: boolean }) {
  const Arrow = owe ? ArrowUpRightIcon : ArrowDownLeftIcon
  return (
    <Arrow aria-hidden className="size-[1.05em] shrink-0" strokeWidth={2.6} />
  )
}

interface Refund {
  net: number
  /** The charges to come counted in `net`, signed like it. */
  coming: number
  /** When it falls: « le 5 janv. ». */
  when: string | null
}

/**
 * The transfer the refund asks for, the same figure as « Voir le
 * remboursement » (the owner, 2026-12-19: « 17 € et là 458 €, c'est un peu
 * chaud »): what is open today plus the charges to come ticked by default
 * (all of them), and the day of the last one. What is open
 * today while her charges load.
 */
function useRefund(data: ContactOwedDto): Refund {
  const options = useQuery(payAheadQuery(data.contact.id))
  const charges = options.data?.charges
  return useMemo(() => {
    const today = data.contact.owedToMeCents - data.contact.iOweCents
    if (!charges) return { net: today, coming: 0, when: null }
    const recap = transferRecap(data, charges, {
      ticks: defaultTicks(comingLines(charges)),
      from: `${currentMonth()}-01`,
    })
    return {
      net: recap.netCents,
      coming: recap.tickedCents,
      when: comingWhen(recap.ticked, shortDay),
    }
  }, [data, charges])
}

const coverLabel = (name: string, net: number) =>
  net < 0 ? `Vous devez à ${name}` : `${name} vous doit`
