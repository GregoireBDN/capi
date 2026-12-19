import { cn } from '@capi/ui'
import {
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  HandCoinsIcon,
  UserIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { ContactOwedDto } from '#/api/types.gen'
import { colorOfContact, initialsOf } from './ContactAvatar'
import { shortCents } from './DebtArrows'
import { shortDay } from './format'
import { paidAhead } from './PaidAhead'
import { comingOutTotal, comingTotal } from './coming'
import { RepaymentRequest } from './RepaymentRequest'

/**
 * The top of a person's page as the picture sent to them (#1213, the
 * owner's « A · Carte de l'image », 2026-12-19, back to it after trying a
 * full-width cover): a card in Capi's blue, « Virement à faire », the
 * figure in white, what it comes to with the charges still to come, who
 * sends it to whom in a glass pill, then « Voir le remboursement » in white.
 * No « Compenser »: the refund nets everything (#1230). Nothing open and
 * nothing to come: « Tout est réglé » in the card.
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
        className="relative isolate overflow-hidden rounded-[1.6rem] bg-[linear-gradient(135deg,#5b8ef5,#2f63e0_55%,#1b3fa6)] px-4 pt-4 pb-4 text-white shadow-[0_14px_30px_-14px_#2f63e0]"
      >
        <Shine />
        <p className="text-[0.6rem] font-semibold tracking-[0.12em] text-white/80 uppercase">
          {settled
            ? name
            : net === 0
              ? 'Quittes aujourd’hui'
              : 'Virement à faire'}
        </p>
        {settled ? (
          <p className="mt-2 flex items-center gap-2 text-[1.1rem] font-bold">
            <span className="grid size-8 place-items-center rounded-full bg-white text-[#2f63e0]">
              <CheckIcon aria-hidden className="size-5" strokeWidth={3} />
            </span>
            Tout est réglé
          </p>
        ) : (
          <p
            data-slot="person-summary-value"
            className="mt-1 text-[2.9rem] leading-none font-extrabold tracking-tight whitespace-nowrap tabular-nums"
          >
            {shortCents(Math.abs(net))}
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap gap-1.5 empty:hidden">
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
        {!settled && net !== 0 && <WhoPays name={name} theyPay={net > 0} />}
        {!settled && <PayAheadButton onPayAhead={onPayAhead} />}
      </section>
      <RepaymentRequest contact={contact} />
    </div>
  )
}

const coverLabel = (name: string, net: number) =>
  net < 0 ? `Vous devez à ${name}` : `${name} vous doit`

/** « Voir le remboursement », in white at the foot of the card. */
function PayAheadButton({ onPayAhead }: { onPayAhead: () => void }) {
  return (
    <button
      type="button"
      onClick={onPayAhead}
      className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[0.8rem] font-bold whitespace-nowrap max-[359px]:text-[0.7rem] text-[#1d4ed8] shadow-[0_8px_20px_-10px_#0f2a7a] active:scale-[0.98] [&_svg]:size-5"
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

/** « Vous → Camille » in a glass pill, the payer first. */
function WhoPays({ name, theyPay }: { name: string; theyPay: boolean }) {
  const me = (
    <Person label="Vous" end={theyPay}>
      <span className="grid size-[1.5rem] shrink-0 place-items-center rounded-full bg-[#0f2a7a] ring-2 ring-white">
        <UserIcon aria-hidden className="size-3.5" />
      </span>
    </Person>
  )
  const them = (
    <Person label={name} end={!theyPay}>
      <span
        className={cn(
          'grid size-[1.5rem] shrink-0 place-items-center rounded-full text-[0.5rem] font-bold ring-2 ring-white',
          colorOfContact(name),
        )}
      >
        {initialsOf(name)}
      </span>
    </Person>
  )
  return (
    <div
      role="img"
      aria-label={theyPay ? `${name} → vous` : `Vous → ${name}`}
      className="mt-4 flex h-[2.4rem] items-center justify-between gap-1.5 rounded-full border border-white/30 bg-white/15 px-1.5"
    >
      {theyPay ? them : me}
      <span className="grid size-[1.3rem] shrink-0 place-items-center rounded-full bg-white text-[#2f63e0]">
        <ArrowRightIcon aria-hidden className="size-4" strokeWidth={2.6} />
      </span>
      {theyPay ? me : them}
    </div>
  )
}

function Person({
  label,
  end,
  children,
}: {
  label: string
  end: boolean
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'flex min-w-0 flex-1 items-center gap-1.5 text-[0.65rem] font-semibold',
        end && 'flex-row-reverse text-right',
      )}
    >
      {children}
      <span className="truncate max-[359px]:sr-only">{label}</span>
    </span>
  )
}
