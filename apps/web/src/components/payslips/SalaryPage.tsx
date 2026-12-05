import {
  Alert,
  AlertTitle,
  Button,
  cn,
  SegmentedControl,
  SegmentedControlItem,
  Skeleton,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckIcon,
  Link2Icon,
  MinusIcon,
  PencilIcon,
  ReceiptTextIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type {
  PayslipDto,
  PayslipYearDto,
  SalaryMonthDto,
} from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { PayBar } from './PayBar'
import { PayslipEditor } from './PayslipEditor'
import { SalaryEditor } from './SalaryEditor'
import {
  afterPayslipsChanged,
  payslipErrorMessage,
  payslipsQuery,
  updatePayslip,
} from './queries'

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

/** `2026-11` → « Novembre ». */
function nameOf(month: string): string {
  const [year, number] = month.split('-').map(Number)
  const text = monthName.format(new Date(Date.UTC(year, number - 1, 1)))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** `2026-01` → « janv. 2026 ». */
const sinceLabel = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
function since(month: string): string {
  const [year, number] = month.split('-').map(Number)
  return sinceLabel.format(new Date(Date.UTC(year, number - 1, 1)))
}

type Editing =
  | { kind: 'salary'; cents?: number; month?: string }
  | { kind: 'payslip'; payslip?: PayslipDto; month?: string }
  | null

/**
 * « Salaire » (#791): the salary set by hand in large (always one, 0 € when
 * none), then each month of the year, the salary, its payslip and the bank
 * row agreeing (green) or not (amber). The payslips (« B · Barres »): where
 * the gross went, as a bar. Information only: income is the bank rows.
 */
export function SalaryPage({
  year,
  onYearChange,
}: {
  year?: number
  onYearChange: (year: number) => void
}) {
  const query = useQuery(payslipsQuery(year))
  const data = query.data
  const [editing, setEditing] = useState<Editing>(null)

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Salaire"
        description="Mon salaire, les fiches de paie, le virement."
        actions={[
          {
            label: 'Ajouter une fiche de paie',
            icon: <ReceiptTextIcon />,
            onSelect: () => setEditing({ kind: 'payslip' }),
            primary: true,
          },
          ...(data?.salary.categoryId
            ? [
                {
                  label: 'Modifier mon salaire',
                  icon: <PencilIcon />,
                  onSelect: () => setEditing({ kind: 'salary' }),
                },
              ]
            : []),
        ]}
      />
      {query.isError && !data ? (
        <Alert variant="destructive">
          <AlertTitle>Impossible de charger le salaire.</AlertTitle>
        </Alert>
      ) : !data ? (
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-36 rounded-[var(--radius-card)]" />
          <Skeleton className="h-72 rounded-[var(--radius-card)]" />
        </div>
      ) : (
        <div className="space-y-4">
          <SalaryFigure
            data={data}
            onEdit={() => setEditing({ kind: 'salary' })}
          />
          {data.years.length > 1 && (
            <SegmentedControl
              fullWidth
              aria-label="Année"
              value={String(data.year)}
              onValueChange={(value) => onYearChange(Number(value))}
            >
              {data.years.slice(0, 4).map((y) => (
                <SegmentedControlItem key={y} value={String(y)}>
                  {y}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          )}
          <YearTotals data={data} />
          <Months
            data={data}
            onOpen={(month, payslip) =>
              setEditing({ kind: 'payslip', payslip, month })
            }
            onUseAmount={(cents, month) =>
              setEditing({ kind: 'salary', cents, month })
            }
          />
        </div>
      )}
      {data?.salary.categoryId && (
        <SalaryEditor
          open={editing?.kind === 'salary'}
          onOpenChange={(open) => !open && setEditing(null)}
          categoryId={data.salary.categoryId}
          currentCents={data.salary.currentCents}
          initialCents={editing?.kind === 'salary' ? editing.cents : undefined}
          initialMonth={editing?.kind === 'salary' ? editing.month : undefined}
        />
      )}
      <PayslipEditor
        open={editing?.kind === 'payslip'}
        onOpenChange={(open) => !open && setEditing(null)}
        payslip={editing?.kind === 'payslip' ? editing.payslip : undefined}
        initialMonth={editing?.kind === 'payslip' ? editing.month : undefined}
      />
    </div>
  )
}

function SalaryFigure({
  data,
  onEdit,
}: {
  data: PayslipYearDto
  onEdit: () => void
}) {
  const { salary } = data
  const amount = formatWholeEuros(salary.currentCents)
  const sinceText = salary.since ? `depuis ${since(salary.since)}` : 'à définir'
  const edit = salary.categoryId ? (
    <Button
      iconOnly
      variant="secondary"
      outline
      className="touch-hitbox size-11 shrink-0 rounded-full"
      aria-label="Modifier mon salaire"
      onClick={onEdit}
    >
      <PencilIcon />
    </Button>
  ) : null
  return (
    <section className="bg-chart-income/12 rounded-card relative space-y-1 p-5 text-center">
      <div className="absolute top-3 right-3">{edit}</div>
      <p className="text-muted-foreground px-8 text-sm whitespace-nowrap">
        Mon salaire
      </p>
      <p
        className={cn(
          'text-4xl font-semibold whitespace-nowrap tabular-nums',
          salary.currentCents > 0
            ? 'text-chart-delta-good'
            : 'text-muted-foreground',
        )}
      >
        {amount}
      </p>
      <p className="text-muted-foreground text-sm">
        par mois · <span className="whitespace-nowrap">{sinceText}</span>
      </p>
    </section>
  )
}

/** The year's gross and net taxable, label above value. */
function YearTotals({ data }: { data: PayslipYearDto }) {
  if (data.payslips.length === 0) return null
  return (
    <div className="grid grid-cols-2 items-start gap-2.5">
      <Figure
        label={`Brut ${data.year}`}
        value={formatWholeEuros(data.totals.grossCents)}
      />
      <Figure
        label="Net imposable"
        value={formatWholeEuros(data.totals.netTaxableCents)}
      />
    </div>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass-card rounded-card min-w-0 p-3">
      <p className="text-muted-foreground cap-trim-truncate text-xs">{label}</p>
      <p className="text-lg font-semibold whitespace-nowrap tabular-nums">
        {value}
      </p>
    </div>
  )
}

function Months({
  data,
  onOpen,
  onUseAmount,
}: {
  data: PayslipYearDto
  onOpen: (month: string, payslip?: PayslipDto) => void
  onUseAmount: (cents: number, month: string) => void
}) {
  const byId = new Map(data.payslips.map((p) => [p.id, p]))
  const max = Math.max(1, ...data.payslips.map((p) => p.grossCents))
  if (data.months.length === 0) return null
  return (
    <section className="space-y-2" aria-label="Mois par mois">
      {data.payslips.length > 0 && (
        <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs">
          <Legend className="bg-chart-income">Net payé</Legend>
          <Legend className="bg-warning">Impôt</Legend>
          <Legend className="bg-muted-foreground/35">Cotisations</Legend>
        </p>
      )}
      <ol className="space-y-2">
        {data.months.map((month) => (
          <MonthRow
            key={month.month}
            month={month}
            payslip={month.payslipId ? byId.get(month.payslipId) : undefined}
            max={max}
            onOpen={() =>
              onOpen(
                month.month,
                month.payslipId ? byId.get(month.payslipId) : undefined,
              )
            }
            onUseAmount={onUseAmount}
          />
        ))}
      </ol>
    </section>
  )
}

function Legend({
  className,
  children,
}: {
  className: string
  children: React.ReactNode
}) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden className={cn('size-2.5 rounded-[3px]', className)} />
      {children}
    </span>
  )
}

const STATUS = {
  match: {
    icon: <CheckIcon />,
    className: 'bg-chart-income text-white',
    label: 'concorde',
  },
  gap: {
    icon: <TriangleAlertIcon />,
    className: 'bg-warning text-warning-foreground',
    label: 'écart',
  },
  none: {
    icon: <MinusIcon />,
    className: 'bg-muted text-muted-foreground',
    label: 'rien encore',
  },
} as const

function MonthRow({
  month,
  payslip,
  max,
  onOpen,
  onUseAmount,
}: {
  month: SalaryMonthDto
  payslip?: PayslipDto
  max: number
  onOpen: () => void
  onUseAmount: (cents: number, month: string) => void
}) {
  const status = STATUS[month.status]
  const shown =
    payslip?.netPaidCents ?? (month.receivedCents || month.salaryCents)
  const gapFromPayslip = payslip && payslip.netPaidCents !== month.salaryCents
  return (
    <li
      className="glass-card rounded-card space-y-2 p-3"
      data-status={month.status}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpen}
          className="touch-hitbox flex min-w-0 flex-1 items-center gap-3 text-left outline-none"
          aria-label={`${nameOf(month.month)} : ${status.label}${payslip ? '' : ', ajouter sa fiche de paie'}`}
        >
          <span
            aria-hidden
            className={cn(
              'grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4',
              status.className,
            )}
          >
            {status.icon}
          </span>
          <span className="cap-trim-truncate min-w-0 flex-1 font-medium">
            {nameOf(month.month)}
          </span>
          <span
            className={cn(
              'font-semibold whitespace-nowrap tabular-nums',
              !payslip && month.receivedCents === 0 && 'text-muted-foreground',
            )}
          >
            {formatWholeEuros(shown)}
          </span>
        </button>
      </div>
      {payslip && (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <PayBar
              gross={payslip.grossCents}
              tax={payslip.incomeTaxCents}
              paid={payslip.netPaidCents}
              max={max}
            />
          </div>
          <LinkSlot payslip={payslip} />
        </div>
      )}
      {gapFromPayslip && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-muted-foreground text-sm">
            Salaire {formatCents(month.salaryCents)}
          </span>
          <Button
            size="sm"
            variant="secondary"
            outline
            onClick={() => onUseAmount(payslip.netPaidCents, month.month)}
          >
            Passer à {formatWholeEuros(payslip.netPaidCents)}
          </Button>
        </div>
      )}
    </li>
  )
}

/** Linked: a green link; a bank row proposed: « Relier » it; else room kept. */
function LinkSlot({ payslip }: { payslip?: PayslipDto }) {
  const queryClient = useQueryClient()
  const proposed = payslip?.proposedTransaction
  const link = useMutation({
    mutationFn: () =>
      updatePayslip(payslip!.id, { transactionId: proposed!.id }),
    onSuccess: async () => {
      await afterPayslipsChanged(queryClient)
      toast.success('Virement relié')
    },
    onError: (e) => toast.error(payslipErrorMessage(e)),
  })
  if (payslip?.transaction) {
    return (
      <span
        role="img"
        aria-label={`Relié au virement du ${formatShortDay(payslip.transaction.bookingDate)}`}
        className="bg-chart-income/15 text-chart-income grid size-7 shrink-0 place-items-center rounded-full [&_svg]:size-3.5"
      >
        <Link2Icon />
      </span>
    )
  }
  if (payslip && proposed) {
    return (
      <Button
        size="sm"
        variant="warning"
        outline
        className="touch-hitbox shrink-0"
        aria-label={`Relier au virement du ${formatShortDay(proposed.bookingDate)}`}
        loading={link.isPending}
        onClick={() => link.mutate()}
      >
        <Link2Icon /> Relier
      </Button>
    )
  }
  return null
}
