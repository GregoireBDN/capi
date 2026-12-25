import { cn, wholeEuros } from '@capi/ui'
import { CheckIcon, ChevronRightIcon, ReceiptTextIcon } from 'lucide-react'
import type { PayslipDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { eurosInWords } from '@capi/shared/amount-in-words'
import { barOf } from '@capi/shared/payslip-cascade'

/** Thin white waves behind the cheque, drawn once. */
const WAVES = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="16"><path d="M0 8 Q15 2 30 8 T60 8 T90 8 T120 8" fill="none" stroke="white" stroke-opacity=".09" stroke-width="1.2"/></svg>',
)}")`

/**
 * The month's pay as a blue cheque (« C · Bleu Capi », #1095, the owner,
 * 2026-12-18): a stub on the left lists what the gross lost on the way
 * (contributions, tax, meal vouchers) over the gross; the cheque says the
 * net paid in large, written out under it, and « reçu le 28 » once its
 * bank row is linked; its white « Voir la fiche » opens the payslip (in
 * the cheque, the owner asked). Information only, like the rest of the page.
 */
export function PayCheque({
  payslip,
  onOpen,
}: {
  payslip: PayslipDto
  onOpen: () => void
}) {
  const { paid, contributions, resto, tax } = barOf(payslip)
  const stub = [
    { label: 'Cotisations', cents: contributions },
    { label: 'Impôt', cents: tax },
    { label: 'Resto', cents: resto },
  ].filter((line) => line.cents > 0)
  return (
    // One blue paper (the owner, 2026-12-18: the white stub and the white
    // button looked stuck on): the stub a shade darker, the perforation with
    // dotted, the button frosted in the blue.
    <div
      className={cn(
        '@container relative flex overflow-hidden rounded-[22px] text-white',
        'shadow-[0_18px_36px_-18px_color-mix(in_oklab,var(--primary)_80%,transparent)]',
      )}
      style={{
        backgroundImage: `${WAVES}, linear-gradient(135deg, color-mix(in oklab, var(--primary) 80%, white), var(--primary) 55%, color-mix(in oklab, var(--primary) 70%, black))`,
      }}
    >
      <dl className="flex w-[27cqi] max-w-[8rem] min-w-[5.2rem] shrink-0 flex-col gap-2 bg-black/12 px-2.5 py-4 text-[0.7rem] leading-tight @min-[15rem]:px-3">
        <dt className="sr-only">Retenues</dt>
        {stub.map((line) => (
          <div key={line.label}>
            <dt className="text-white/70">{line.label}</dt>
            <dd className="font-bold whitespace-nowrap tabular-nums">
              −{formatWholeEuros(line.cents)}
            </dd>
          </div>
        ))}
        <div className="mt-auto">
          <dt className="text-white/70">Brut</dt>
          <dd className="font-bold whitespace-nowrap tabular-nums">
            {formatWholeEuros(payslip.grossCents)}
          </dd>
        </div>
      </dl>
      <div className="relative flex min-w-0 flex-1 flex-col px-3 py-4 @min-[15rem]:px-4">
        {/* The perforation between stub and cheque. */}
        <span
          aria-hidden
          className="absolute inset-y-3 left-0 border-l-2 border-dotted border-white/50"
        />
        {/* The month is the page title's; the cheque keeps its words. */}
        <p className="truncate text-[0.7rem] text-white/80">
          Payez contre ce chèque
        </p>
        <p
          aria-label={`Net payé ${formatWholeEuros(paid)}`}
          className="font-figure mt-1 text-[min(52px,15cqi)] leading-none whitespace-nowrap"
        >
          {wholeEuros(formatWholeEuros(paid))}
        </p>
        <p aria-hidden className="mt-1.5 text-[0.7rem] text-white/80 italic">
          {eurosInWords(Math.round(paid / 100))}
        </p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3 text-[0.7rem]">
          {payslip.transaction ? (
            <span className="flex min-w-0 items-center gap-1 pb-2.5 font-bold whitespace-nowrap">
              <CheckIcon aria-hidden className="size-3 shrink-0" />
              reçu le {formatShortDay(payslip.transaction.bookingDate)}
            </span>
          ) : (
            // Not on the account yet: « Reçu ? » under the calendar asks.
            <span />
          )}
          {/* Frosted in the blue, the app's icon-button rhythm: icon
              centred on its ink, words on their capitals (DESIGN.md). */}
          <button
            type="button"
            onClick={onOpen}
            className="touch-hitbox flex h-9 shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 @min-[15rem]:pr-2 text-[0.8rem] font-bold ring-1 ring-white/35 backdrop-blur-sm transition-[transform,background-color] ring-inset hover:bg-white/30 active:scale-[0.97]"
          >
            <ReceiptTextIcon
              aria-hidden
              className="-ml-0.5 hidden size-4 @min-[15rem]:block"
            />
            <span className="cap-trim block">Voir la fiche</span>
            <ChevronRightIcon
              aria-hidden
              className="hidden size-4 @min-[15rem]:block"
            />
          </button>
        </div>
      </div>
    </div>
  )
}
