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
  ChevronRightIcon,
  Link2Icon,
  PencilIcon,
  PlusIcon,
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
import { formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { PayBar } from './PayBar'
import { PayslipEditor } from './PayslipEditor'
import { PAY_COLOURS, PayslipSheet } from './PayslipSheet'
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

type Editing =
  | { kind: 'salary'; cents?: number; month?: string }
  | { kind: 'payslip'; payslip?: PayslipDto; month?: string }
  | null

/**
 * « Salaire » (#791, redone #842): the latest payslip's net paid in large,
 * then each month of the year, its payslip as a bar of where the gross went
 * and its bank row (linked, or « Relier »). A month opens on its payslip
 * from the gross down to the net (« A · Cascade »). Information only:
 * income is the bank rows. The salary set by hand (the budget's planned
 * income) stays behind « Salaire prévu », never compared month by month.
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
  const [openId, setOpenId] = useState<string | null>(null)
  const opened = data?.payslips.find((p) => p.id === openId) ?? null

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Salaire"
        description="Mes fiches de paie, du brut au virement."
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
                  label: 'Salaire prévu',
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
          <Hero
            data={data}
            onOpen={(id) => setOpenId(id)}
            onEditSalary={() => setEditing({ kind: 'salary' })}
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
          <Months
            data={data}
            onOpen={(payslip) => setOpenId(payslip.id)}
            onAdd={(month) => setEditing({ kind: 'payslip', month })}
          />
          <YearTotals data={data} />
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
      <PayslipSheet
        payslip={editing ? null : opened}
        onClose={() => setOpenId(null)}
        onEdit={(payslip) => setEditing({ kind: 'payslip', payslip })}
      />
      <PayslipEditor
        open={editing?.kind === 'payslip'}
        onOpenChange={(open) => !open && setEditing(null)}
        payslip={editing?.kind === 'payslip' ? editing.payslip : undefined}
        initialMonth={editing?.kind === 'payslip' ? editing.month : undefined}
        salary={data?.salary}
        onDeleted={() => setOpenId(null)}
      />
    </div>
  )
}

/**
 * The latest payslip's net paid, its month, gross and bank day; before any
 * payslip, the salary set by hand (« Salaire prévu »).
 */
function Hero({
  data,
  onOpen,
  onEditSalary,
}: {
  data: PayslipYearDto
  onOpen: (id: string) => void
  onEditSalary: () => void
}) {
  const latest = data.payslips.at(0)
  if (!latest) {
    const { salary } = data
    return (
      <section className="bg-chart-income/12 rounded-card relative space-y-1 p-5 text-center">
        <p className="text-muted-foreground text-sm">Salaire prévu</p>
        <p
          className={cn(
            'text-4xl font-semibold whitespace-nowrap tabular-nums',
            salary.currentCents > 0
              ? 'text-chart-delta-good'
              : 'text-muted-foreground',
          )}
        >
          {formatWholeEuros(salary.currentCents)}
        </p>
        {salary.categoryId && (
          <Button size="sm" variant="secondary" outline onClick={onEditSalary}>
            <PencilIcon /> Modifier
          </Button>
        )}
      </section>
    )
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(latest.id)}
      className="bg-chart-income/12 rounded-card block w-full space-y-1 p-5 text-center outline-none"
      aria-label={`${nameOf(latest.payMonth)} : net payé ${formatWholeEuros(latest.netPaidCents)}, ouvrir la fiche`}
    >
      <span className="text-muted-foreground block text-sm">
        {nameOf(latest.payMonth)} · net payé
      </span>
      <span className="text-chart-delta-good block text-4xl font-semibold whitespace-nowrap tabular-nums">
        {formatWholeEuros(latest.netPaidCents)}
      </span>
      <span className="text-muted-foreground block text-sm whitespace-nowrap">
        brut {formatWholeEuros(latest.grossCents)}
        {latest.transaction && (
          <>
            {' · '}
            <Link2Icon
              aria-hidden
              className="inline size-3.5 align-[-0.1em]"
            />{' '}
            {formatShortDay(latest.transaction.bookingDate)}
          </>
        )}
      </span>
    </button>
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
  onAdd,
}: {
  data: PayslipYearDto
  onOpen: (payslip: PayslipDto) => void
  onAdd: (month: string) => void
}) {
  const byId = new Map(data.payslips.map((p) => [p.id, p]))
  const max = Math.max(1, ...data.payslips.map((p) => p.grossCents))
  if (data.months.length === 0) return null
  return (
    <section className="space-y-2" aria-label="Mois par mois">
      {data.payslips.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs">
          <Legend colour={PAY_COLOURS.paid}>Net</Legend>
          <Legend colour={PAY_COLOURS.contributions}>Cotisations</Legend>
          <Legend colour={PAY_COLOURS.resto}>Resto</Legend>
          <Legend colour={PAY_COLOURS.tax}>Impôt</Legend>
        </p>
      )}
      <ol className="space-y-2">
        {data.months.map((month) => {
          const payslip = month.payslipId
            ? byId.get(month.payslipId)
            : undefined
          return payslip ? (
            <MonthRow
              key={month.month}
              month={month}
              payslip={payslip}
              max={max}
              onOpen={() => onOpen(payslip)}
            />
          ) : (
            <EmptyMonth
              key={month.month}
              month={month}
              onAdd={() => onAdd(month.month)}
            />
          )
        })}
      </ol>
    </section>
  )
}

function Legend({
  colour,
  children,
}: {
  colour: string
  children: React.ReactNode
}) {
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        aria-hidden
        className="size-2.5 rounded-[3px]"
        style={{ background: colour }}
      />
      {children}
    </span>
  )
}

function MonthRow({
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
  const gap = month.status === 'gap'
  const disc = payslip.transaction
    ? {
        icon: <CheckIcon />,
        className: 'bg-chart-income text-white',
        label: 'reçu',
      }
    : gap
      ? {
          icon: <TriangleAlertIcon />,
          className: 'bg-warning text-warning-foreground',
          label: 'écart avec la banque',
        }
      : {
          icon: <ReceiptTextIcon />,
          className: 'bg-muted text-muted-foreground',
          label: 'pas encore relié',
        }
  return (
    <li
      className="glass-card rounded-card space-y-2.5 p-3"
      data-status={month.status}
    >
      <button
        type="button"
        onClick={onOpen}
        className="touch-hitbox relative flex w-full min-w-0 items-center gap-3 text-left outline-none"
        aria-label={`${nameOf(month.month)} : ${formatWholeEuros(payslip.netPaidCents)}, ${disc.label}, ouvrir la fiche`}
      >
        <span
          aria-hidden
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4',
            disc.className,
          )}
        >
          {disc.icon}
        </span>
        <span className="cap-trim-truncate min-w-0 flex-1 font-medium">
          {nameOf(month.month)}
        </span>
        <span className="font-semibold whitespace-nowrap tabular-nums">
          {formatWholeEuros(payslip.netPaidCents)}
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <PayBar payslip={payslip} max={max} />
        </div>
        <LinkSlot payslip={payslip} />
      </div>
    </li>
  )
}

/** A month without its payslip: what came in, and + to add it. */
function EmptyMonth({
  month,
  onAdd,
}: {
  month: SalaryMonthDto
  onAdd: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onAdd}
        className="rounded-card text-muted-foreground border-muted-foreground/30 flex min-h-14 w-full items-center gap-3 border-2 border-dashed p-3 text-left outline-none"
        aria-label={`${nameOf(month.month)} : ajouter sa fiche de paie`}
      >
        <span
          aria-hidden
          className="bg-muted grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4"
        >
          <PlusIcon />
        </span>
        <span className="cap-trim-truncate min-w-0 flex-1 font-medium">
          {nameOf(month.month)}
        </span>
        {month.receivedCents !== 0 && (
          <span className="whitespace-nowrap tabular-nums">
            {formatWholeEuros(month.receivedCents)}
          </span>
        )}
      </button>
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
