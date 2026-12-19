import { cn } from '@capi/ui'
import { CheckIcon, ClockIcon, HandCoinsIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ContactOwedDto } from '#/api/types.gen'
import { colorOfContact, initialsOf } from './ContactAvatar'
import { shortCents } from './DebtArrows'
import { shortDay } from './format'
import { paidAhead } from './PaidAhead'
import { comingOutTotal, comingTotal } from './coming'
import { RepaymentRequest } from './RepaymentRequest'

/**
 * The top of a person's page as a blue cover (#1213, the owner's « C ·
 * Couverture bleue », 2026-12-19, the picture's colours): the page's way
 * back and name, their disc large, what is to give back in white, what it
 * comes to with the charges still to come, then the two actions inside
 * the cover: « Voir le remboursement » in white (no « Compenser »: the
 * refund nets everything, #1230). Nothing open and nothing to come:
 * « Tout est réglé » on the cover.
 */
export function PersonSummary({
  data,
  header,
  onPayAhead,
}: {
  data: ContactOwedDto
  /** The page's header (‹ and the name), drawn on the cover. */
  header: ReactNode
  onPayAhead: () => void
}) {
  const { contact, expected } = data
  const { name, owedToMeCents, iOweCents } = contact
  const coming = comingTotal(expected)
  const comingOut = comingOutTotal(data.sharedItems)
  const ahead = paidAhead(expected)
  const settled =
    owedToMeCents === 0 && iOweCents === 0 && !coming && !comingOut
  const net = owedToMeCents - iOweCents
  const endNet = net + (coming?.cents ?? 0) - (comingOut?.cents ?? 0)
  const endDate = [coming?.date, comingOut?.date].filter(Boolean).sort().at(-1)
  return (
    <div className="space-y-3">
      <section
        data-slot="person-summary"
        aria-label={settled ? 'Où vous en êtes' : coverLabel(name, net)}
        className="relative isolate -mx-4 -mt-2.5 overflow-hidden rounded-b-[2rem] bg-[linear-gradient(160deg,#5b8ef5,#2f63e0_55%,#1b3fa6)] px-4 pt-2.5 pb-4 text-white sm:mx-0 sm:mt-0 sm:rounded-[2rem]"
      >
        <Shine />
        {header}
        <div className="mt-1 flex flex-col items-center text-center">
          <span
            aria-hidden
            className={cn(
              'grid size-16 place-items-center rounded-full text-[0.95rem] font-bold ring-[3px] ring-white/90',
              colorOfContact(name),
            )}
          >
            {initialsOf(name)}
          </span>
          {settled ? (
            <p className="mt-3 text-[0.8rem] font-semibold">Tout est réglé</p>
          ) : (
            <>
              <p className="mt-3 text-[0.6rem] font-semibold tracking-[0.12em] text-white/80 uppercase">
                {net === 0
                  ? 'Quittes'
                  : net > 0
                    ? 'À vous rendre'
                    : 'À lui rendre'}
              </p>
              <p
                data-slot="person-summary-value"
                className="text-[2.9rem] leading-none font-extrabold tracking-tight whitespace-nowrap tabular-nums"
              >
                {shortCents(Math.abs(net))}
              </p>
            </>
          )}
          <div className="mt-2.5 flex flex-wrap justify-center gap-1.5 empty:hidden">
            {endDate && (
              <Tag icon={<ClockIcon />}>
                {shortDay(endDate)} · {endText(name, endNet)}
              </Tag>
            )}
            {ahead && (
              <Tag icon={<CheckIcon />}>
                {shortCents(ahead.cents)} réglé d’avance
              </Tag>
            )}
          </div>
        </div>
        {!settled && <PayAheadButton onPayAhead={onPayAhead} />}
      </section>
      <RepaymentRequest contact={contact} />
    </div>
  )
}

const coverLabel = (name: string, net: number) =>
  net < 0 ? `Vous devez à ${name}` : `${name} vous doit`

/** « Voir le remboursement », in white at the foot of the cover. */
function PayAheadButton({ onPayAhead }: { onPayAhead: () => void }) {
  return (
    <button
      type="button"
      onClick={onPayAhead}
      className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[0.8rem] font-bold text-[#1d4ed8] shadow-[0_8px_20px_-10px_#0f2a7a] active:scale-[0.98] [&_svg]:size-5"
    >
      <HandCoinsIcon aria-hidden />
      Voir le remboursement
    </button>
  )
}

/** What it comes to once the charges to come are there. */
function endText(name: string, cents: number): string {
  if (cents === 0) return 'quittes'
  return cents > 0
    ? `${name} vous devra ${shortCents(cents)}`
    : `vous devrez ${shortCents(-cents)} à ${name}`
}

/** The picture's light and rings, behind the content. */
function Shine() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(15rem_at_1.5rem_0,#ffffff55,transparent_70%)]"
    >
      <span className="absolute -top-16 -right-14 size-64 rounded-full bg-[repeating-radial-gradient(circle,transparent_0_20px,#ffffff1c_21px_22px)]" />
    </span>
  )
}

function Tag({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[0.6rem] font-semibold [&_svg]:size-3.5 [&_svg]:shrink-0">
      {icon}
      <span className="truncate">{children}</span>
    </span>
  )
}
