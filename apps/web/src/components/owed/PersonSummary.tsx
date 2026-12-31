import { AnswerFigure, Button, deep } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  CheckIcon,
  HandCoinsIcon,
  WalletIcon,
} from 'lucide-react'
import { ContactAvatar } from './ContactAvatar'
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
  defaultTicks,
  refundSlices,
  transferRecap,
} from '@capi/shared/transfer-recap'

/**
 * The top of a person's page (the owner's « Sans carte », 2026-12-30, after
 * he found the blue card of #1213 « trop extravagante »): the screen's
 * `AnswerFigure` on the page, « Camille vous doit », the refund's own total
 * (the charges to come included), a thick bar saying what is open
 * today and what is to come up to which day, then « Voir le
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
  const settled = refund.net === 0 && refund.until === null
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
          label={net === 0 ? 'Quittes' : coverLabel(name, net)}
          value={shortCents(Math.abs(net))}
          exact
        >
          <Made refund={refund} name={name} />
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

/**
 * What the figure is made of, in one thick bar with its amounts inside (the
 * owner's « une barre un peu épaisse », 2026-12-31): what is open today,
 * then the charges to come, pale, and under its end the day they go up to.
 */
function Made({ refund, name }: { refund: Refund; name: string }) {
  const slices = refundSlices(refund.net, refund.coming, {
    name,
    text: shortCents,
  })
  if (slices.length === 0) return null
  const until = refund.until ? `jusqu’au ${shortDay(refund.until)}` : null
  return (
    <div data-slot="person-summary-made" className="space-y-[6px]">
      <SliceBar
        row
        slices={slices}
        color="var(--primary)"
        oweColor={deep('var(--primary)')}
        mark={({ owe }) => <Way owe={owe} name={name} />}
        label={slices.map(({ text }) => text).join(', ')}
      />
      {until && (
        <p className="text-muted-foreground px-1 text-right text-[0.65rem]">
          {until}
        </p>
      )}
    </div>
  )
}

/**
 * Where a part of the figure goes (the owner, 2026-12-31: « qu'on comprenne
 * bien que c'est pour elle et que c'est une rentrée d'argent »): ↗ and their
 * disc, or ↙ and a wallet, the owner's.
 */
function Way({ owe, name }: { owe?: boolean; name: string }) {
  if (owe)
    return (
      <>
        <ArrowUpRightIcon aria-hidden className={GLYPH} strokeWidth={2.6} />
        <ContactAvatar name={name} className="size-[2.2em] text-[0.6em]" />
      </>
    )
  return (
    <>
      <ArrowDownLeftIcon aria-hidden className={GLYPH} strokeWidth={2.6} />
      <WalletIcon aria-hidden className={GLYPH} strokeWidth={2.4} />
    </>
  )
}

const GLYPH = 'size-[1.05em] shrink-0'

interface Refund {
  net: number
  /** The charges to come counted in `net`, signed like it. */
  coming: number
  until: string | null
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
    if (!charges) return { net: today, coming: 0, until: null }
    const recap = transferRecap(data, charges, {
      ticks: defaultTicks(comingLines(charges)),
      from: `${currentMonth()}-01`,
    })
    const until =
      recap.ticked
        .map((line) => line.date)
        .sort()
        .at(-1) ?? null
    return { net: recap.netCents, coming: recap.tickedCents, until }
  }, [data, charges])
}

const coverLabel = (name: string, net: number) =>
  net < 0 ? `Vous devez à ${name}` : `${name} vous doit`
