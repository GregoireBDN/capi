import { Button, cn, Legend } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  PlusIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import type {
  PayslipDto,
  PayslipYearDto,
  SalaryMonthDto,
} from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { PayBar } from './PayBar'
import { PAY_COLOURS } from './PayslipSheet'
import {
  afterPayslipsChanged,
  payslipErrorMessage,
  updatePayslip,
} from './queries'

const longMonth = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})
const shortMonth = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

function dateOf(month: string): Date {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1, 1))
}

/** `2026-11` → « Novembre ». */
export function nameOf(month: string): string {
  const text = longMonth.format(dateOf(month))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** `2026-11` → « Nov. ». */
function shortOf(month: string): string {
  const text = shortMonth.format(dateOf(month))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * ‹ 2026 › over the calendar (the owner's « C · Calendrier », #1095): one
 * year back or forward among the years with a payslip.
 */
export function YearSteps({
  data,
  onYearChange,
}: {
  data: PayslipYearDto
  onYearChange: (year: number) => void
}) {
  const years = [...data.years].sort((a, b) => a - b)
  const year = data.year ?? years.at(-1) ?? new Date().getFullYear()
  const index = years.indexOf(year)
  const older = index > 0 ? years[index - 1] : undefined
  const newer =
    index >= 0 && index < years.length - 1 ? years[index + 1] : undefined
  return (
    <div className="flex items-center justify-between px-1 pt-2">
      <Button
        variant="secondary"
        iconOnly
        aria-label={older ? `Année ${older}` : 'Année précédente'}
        disabled={older === undefined}
        onClick={() => older && onYearChange(older)}
      >
        <ChevronLeftIcon />
      </Button>
      <h2 className="text-lg font-bold tabular-nums">{year}</h2>
      <Button
        variant="secondary"
        iconOnly
        aria-label={newer ? `Année ${newer}` : 'Année suivante'}
        disabled={newer === undefined}
        onClick={() => newer && onYearChange(newer)}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  )
}

/**
 * The year's twelve months in a 3 × 4 grid (« C · Calendrier »): each a
 * small white card with its short name, a disc for where its pay stands
 * (✓ on the account, a clock before, ⚠ a gap), its net paid and the bar
 * of where the gross went; a tap opens its payslip. A month gone without
 * one has a blue +; a month to come stays faint. Under the grid, any pay
 * waiting for « Reçu ? ».
 */
export function SalaryCalendar({
  data,
  onOpen,
  onAdd,
}: {
  data: PayslipYearDto
  onOpen: (payslip: PayslipDto) => void
  onAdd: (month: string) => void
}) {
  const byId = new Map(data.payslips.map((p) => [p.id, p]))
  const known = new Map(data.months.map((m) => [m.month, m]))
  const year = data.year ?? data.years.at(0) ?? new Date().getFullYear()
  const max = Math.max(1, ...data.payslips.map((p) => p.grossCents))
  const months = Array.from(
    { length: 12 },
    (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`,
  )
  const waiting = data.payslips.filter(
    (p) => !p.transaction && p.proposedTransaction,
  )
  return (
    <section className="space-y-3" aria-label="Mois par mois">
      {data.payslips.length > 0 && <PayLegend />}
      <ol className="grid grid-cols-3 gap-2">
        {months.map((month) => {
          const entry = known.get(month)
          const payslip = entry?.payslipId
            ? byId.get(entry.payslipId)
            : undefined
          return (
            <li key={month} className="min-w-0">
              {payslip && entry ? (
                <PayTile
                  month={entry}
                  payslip={payslip}
                  max={max}
                  onOpen={() => onOpen(payslip)}
                />
              ) : entry ? (
                <EmptyTile month={entry} onAdd={() => onAdd(month)} />
              ) : (
                <span
                  className="text-muted-foreground/60 block rounded-2xl px-2.5 py-2 text-sm font-semibold"
                  aria-label={`${nameOf(month)} : à venir`}
                >
                  {shortOf(month)}
                </span>
              )}
            </li>
          )
        })}
      </ol>
      {waiting.length > 0 && (
        <ul className="space-y-2">
          {waiting.map((payslip) => (
            <li
              key={payslip.id}
              className="flex items-center justify-between gap-3 px-1"
            >
              <span className="min-w-0 truncate text-sm font-medium">
                {nameOf(payslip.payMonth)}
                <span className="text-muted-foreground">
                  {' · le '}
                  {Number(
                    payslip.proposedTransaction!.bookingDate.slice(8, 10),
                  )}
                </span>
              </span>
              <LinkSlot payslip={payslip} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function PayLegend() {
  return (
    <Legend
      className="gap-x-4 px-1"
      items={[
        { label: 'Net', color: PAY_COLOURS.paid, marker: 'square' },
        {
          label: 'Cotisations',
          color: PAY_COLOURS.contributions,
          marker: 'square',
        },
        { label: 'Resto', color: PAY_COLOURS.resto, marker: 'square' },
        { label: 'Impôt', color: PAY_COLOURS.tax, marker: 'square' },
      ]}
    />
  )
}

function discOf(month: SalaryMonthDto, payslip: PayslipDto) {
  if (payslip.transaction) {
    return {
      icon: <CheckIcon strokeWidth={3} />,
      className: 'bg-chart-income text-white',
      label: 'arrivé sur le compte',
    }
  }
  if (month.status === 'gap') {
    return {
      icon: <TriangleAlertIcon />,
      className: 'bg-warning text-warning-foreground',
      label: 'écart avec la banque',
    }
  }
  return {
    icon: <ClockIcon />,
    className: 'bg-muted text-muted-foreground',
    label: 'pas encore arrivé sur le compte',
  }
}

const TILE =
  'glass-card focus-visible:ring-ring/50 flex w-full flex-col gap-1.5 rounded-2xl px-2.5 py-2 text-left max-[360px]:px-2 outline-none focus-visible:ring-[3px] active:scale-[0.97] transition-transform duration-150 ease-out motion-reduce:transition-none'

function PayTile({
  month,
  payslip,
  max,
  onOpen,
}: {
  month: SalaryMonthDto
  payslip: PayslipDto
  max: number
  onOpen: () => void
}) {
  const disc = discOf(month, payslip)
  return (
    <button
      type="button"
      onClick={onOpen}
      data-status={month.status}
      className={TILE}
      aria-label={`${nameOf(month.month)} : ${formatWholeEuros(payslip.netPaidCents)}, ${disc.label}, ouvrir la fiche`}
    >
      <span
        aria-hidden
        className="flex items-center justify-between gap-1 max-[360px]:gap-0.5"
      >
        {/* Under 360px a smaller name and disc, so « Févr. » is never cut. */}
        <span className="truncate text-sm font-semibold max-[360px]:text-xs">
          {shortOf(month.month)}
        </span>
        <span
          className={cn(
            'grid size-[1.1rem] shrink-0 place-items-center rounded-full max-[360px]:size-[0.85rem] [&_svg]:size-[0.7rem] max-[360px]:[&_svg]:size-[0.55rem]',
            disc.className,
          )}
        >
          {disc.icon}
        </span>
      </span>
      <span
        aria-hidden
        className="text-[min(0.82rem,4.6cqi)] font-bold whitespace-nowrap tabular-nums"
      >
        {formatWholeEuros(payslip.netPaidCents)}
      </span>
      <PayBar payslip={payslip} max={max} className="h-1.5" />
    </button>
  )
}

/** A month gone without its payslip: a blue + to add it. */
function EmptyTile({
  month,
  onAdd,
}: {
  month: SalaryMonthDto
  onAdd: () => void
}) {
  return (
    <button
      type="button"
      onClick={onAdd}
      className={cn(TILE, 'text-muted-foreground')}
      aria-label={`${nameOf(month.month)} : ajouter sa fiche de paie`}
    >
      <span aria-hidden className="truncate text-sm font-semibold">
        {shortOf(month.month)}
      </span>
      <span
        aria-hidden
        className="bg-primary/10 text-primary grid size-7 place-items-center rounded-full [&_svg]:size-4"
      >
        <PlusIcon />
      </span>
    </button>
  )
}

/** « Reçu ? » confirms the bank row that looks like this payslip's. */
function LinkSlot({ payslip }: { payslip: PayslipDto }) {
  const queryClient = useQueryClient()
  const proposed = payslip.proposedTransaction
  const link = useMutation({
    mutationFn: () =>
      updatePayslip(payslip.id, { transactionId: proposed!.id }),
    onSuccess: async () => {
      await afterPayslipsChanged(queryClient)
      toast.success('Arrivé sur le compte')
    },
    onError: (e) => toast.error(payslipErrorMessage(e)),
  })
  if (!proposed) return null
  return (
    <Button
      size="sm"
      variant="warning"
      outline
      className="touch-hitbox relative shrink-0"
      aria-label={`${nameOf(payslip.payMonth)} arrivé sur le compte le ${formatShortDay(proposed.bookingDate)} ?`}
      loading={link.isPending}
      onClick={() => link.mutate()}
    >
      <CheckIcon /> Reçu ?
    </Button>
  )
}
