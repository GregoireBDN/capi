import { AnswerFigure, Button, Skeleton } from '@capi/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BanknoteIcon, PencilIcon, PlusIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CalmPage } from './Calm.proto'
import type { PayslipDto, PayslipYearDto } from '#/api/types.gen'
import { menuPageLead, PageHeader } from '#/components/app-shell'
import { MonthTitleLabel } from '#/components/month'
import { PillChoice } from '#/components/shared'
import { RecurringIncomes } from '#/components/subscriptions'
import { budgetMonthQuery, PlanSheet } from '#/components/budget'
import type { Plan } from '@capi/shared/budget-plan'
import { categoriesQuery } from '#/lib/queries'
import { currentMonth } from '@capi/shared/calendar'
import { payslipMonths } from '@capi/shared/month-picker'
import { formatWholeEuros } from '@capi/shared/money'
import { LoadError } from '#/components/errors'
import { PayCheque } from './PayCheque'
import { nameOf, SalaryCalendar } from './SalaryCalendar'
import { YearBar } from './SalaryBars'
import { PayslipEditor } from './PayslipEditor'
import { PayslipSheet } from './PayslipSheet'
import { afterPayslipsChanged, payslipQuery, payslipsQuery } from './queries'

/** What the address says: a year, the cheque's month, a payslip opened. */
export interface SalarySearch {
  year?: number
  month?: string
  payslip?: string
}

type Editing = { kind: 'payslip'; payslip?: PayslipDto; month?: string } | null

/**
 * « Salaire » (#791, redone #842; « C · Calendrier », #1095): the latest
 * payslip's net paid in large over its gross as a talk bar, ‹ 2026 › and
 * the year's net taxable over its gross in one bar,
 * then the year's twelve months in a grid, its payslip as a bar of where the gross went
 * and whether it reached the bank (✓, or « Reçu ? »). A month opens on its payslip
 * from the gross down to the net (« A · Cascade »). Information only:
 * income is the bank rows. The salary set by hand (the budget's planned
 * income) stays behind « Salaire prévu », never compared month by month.
 */
export function SalaryPage({
  search,
  onSearch,
}: {
  search: SalarySearch
  onSearch: (search: SalarySearch) => void
}) {
  const onYearChange = (year: number) => onSearch({ year })
  const query = useQuery(payslipsQuery(search.year ?? yearOf(search.month)))
  const data = query.data
  const [editing, setEditing] = useState<Editing>(null)
  const { opened, setOpenId } = useOpenedPayslip(data, search, onSearch)
  const { month, picker } = useChequeMonth(data, search.month, onSearch)
  const queryClient = useQueryClient()
  const [salaryPlan, setSalaryPlan] = useState<Plan | null>(null)
  const currentSalary = useCurrentSalary(data)
  const [v, setV] = useState('')
  useEffect(() => { const f = () => setV(localStorage.getItem('v') ?? ''); f(); window.addEventListener('v', f) }, [])
  const openSalary = currentSalary
    ? () => setSalaryPlan(currentSalary)
    : undefined

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Salaire"
        // Opened from the menu: its tile goes back there (the owner, #1095).
        {...menuPageLead(<BanknoteIcon />)}
        description={
          picker ? (
            <MonthTitleLabel {...picker} />
          ) : (
            'Mes fiches de paie, du brut au virement.'
          )
        }
        main={{
          label: 'Ajouter une fiche de paie',
          onSelect: () => setEditing({ kind: 'payslip' }),
        }}
        actions={
          // Once it has a category.
          openSalary
            ? [
                {
                  label: 'Salaire prévu',
                  icon: <PencilIcon />,
                  onSelect: openSalary,
                },
              ]
            : []
        }
      />
      {query.isError && !data ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : !data ? (
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-36 rounded-[var(--radius-card)]" />
          <Skeleton className="h-72 rounded-[var(--radius-card)]" />
        </div>
      ) : v ? (
        <div className="space-y-6">
          <CalmPage v={v} data={data} month={month} onOpen={setOpenId} onAdd={(m) => setEditing({ kind: 'payslip', month: m })} onYear={onYearChange} />
          <RecurringIncomes />
        </div>
      ) : (
        <div className="space-y-4">
          <Hero
            data={data}
            month={month}
            onOpen={(id) => setOpenId(id)}
            onAdd={(target) => setEditing({ kind: 'payslip', month: target })}
            onEditSalary={openSalary}
          />
          {data.years.length > 1 && (
            <PillChoice
              label="Année"
              className="pt-3"
              value={data.year ?? data.years[0]}
              options={data.years
                .slice(0, 4)
                .map((y) => ({ value: y, label: String(y) }))}
              onChange={onYearChange}
            />
          )}
          <YearBar data={data} />
          <SalaryCalendar
            data={data}
            onOpen={(payslip) => setOpenId(payslip.id)}
            onAdd={(target) => setEditing({ kind: 'payslip', month: target })}
          />
          <RecurringIncomes />
        </div>
      )}
      <PlanSheet
        plan={salaryPlan}
        onClose={() => setSalaryPlan(null)}
        onChanged={() => afterPayslipsChanged(queryClient)}
      />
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
 * « Salaire prévu » as the budget form takes it (#1265): the planned income
 * of the « Salaire » category this month, its note read from the budget.
 */
function useCurrentSalary(data: PayslipYearDto | undefined): Plan | null {
  const month = currentMonth()
  const budget = useQuery(budgetMonthQuery(month))
  const categories = useQuery(categoriesQuery)
  const id = data?.salary.categoryId
  const category = categories.data?.find((one) => one.id === id)
  if (!data || !category || !budget.data) return null
  const line = budget.data.income.items.find((one) => one.categoryId === id)
  return {
    kind: 'income',
    month,
    category,
    amountCents: line?.plannedCents,
    note: line?.note,
  }
}

const yearOf = (month?: string) =>
  month ? Number(month.slice(0, 4)) : undefined

/**
 * The payslip shown from its gross down to its net: a tap's, else the one
 * an answer of Capi leads to (#1713), whatever its year.
 */
function useOpenedPayslip(
  data: PayslipYearDto | undefined,
  { payslip: asked, ...rest }: SalarySearch,
  onSearch: (search: SalarySearch) => void,
) {
  const [tapped, setTapped] = useState<string | null>(null)
  const id = tapped ?? asked ?? null
  const alone = useQuery({ ...payslipQuery(asked ?? ''), enabled: !!asked })
  const opened =
    data?.payslips.find((one) => one.id === id) ??
    (alone.data?.id === id ? alone.data : null)
  function setOpenId(next: string | null) {
    setTapped(next)
    if (!next && asked) onSearch(rest)
  }
  return { opened: opened ?? null, setOpenId }
}

/**
 * The cheque's month, in the title like Bilan (the owner, 2026-12-18): the
 * latest payslip's until the picker moves it; a month of another
 * year loads that year.
 */
function useChequeMonth(
  data: PayslipYearDto | undefined,
  asked: string | undefined,
  onSearch: (search: SalarySearch) => void,
) {
  const month = asked ?? data?.payslips.at(0)?.payMonth ?? null
  const onMonthChange = (target: string) => onSearch({ month: target })
  // Payslips can be older than the first bank statement.
  const firstYear = data?.years.length ? Math.min(...data.years) : null
  const picker = month
    ? {
        month,
        onMonthChange,
        max: currentMonth(),
        first: firstYear ? `${firstYear}-01` : undefined,
        ...(data && payslipMonths(data)),
      }
    : null
  return { month, picker }
}

/**
 * The chosen month's payslip as a cheque (« C · Bleu Capi ») with its
 * « Voir la fiche » inside; a month without one, a button to add it; before any
 * payslip, the salary set by hand (« Salaire prévu »).
 */
function Hero({
  data,
  month: target,
  onOpen,
  onAdd,
  onEditSalary,
}: {
  data: PayslipYearDto
  month: string | null
  onOpen: (id: string) => void
  onAdd: (month: string) => void
  /** Absent until its category and amount are loaded. */
  onEditSalary?: () => void
}) {
  if (!target) {
    const { salary } = data
    return (
      <AnswerFigure
        label="Salaire prévu"
        value={formatWholeEuros(salary.currentCents)}
        tone={salary.currentCents > 0 ? 'good' : 'neutral'}
      >
        {onEditSalary && (
          <Button size="sm" variant="secondary" outline onClick={onEditSalary}>
            <PencilIcon /> Modifier
          </Button>
        )}
      </AnswerFigure>
    )
  }
  const payslip = data.payslips.find((p) => p.payMonth === target)
  const name = nameOf(target).toLowerCase()
  return (
    <section aria-label={nameOf(target)}>
      {payslip ? (
        <PayCheque payslip={payslip} onOpen={() => onOpen(payslip.id)} />
      ) : (
        <div className="card-surface space-y-3 rounded-[22px] px-4 py-5 text-center">
          <p className="text-muted-foreground text-sm">
            Pas de fiche de paie en {name}.
          </p>
          <Button className="h-11 gap-2" onClick={() => onAdd(target)}>
            <PlusIcon aria-hidden className="-ml-0.5" />
            <span className="cap-trim block">Ajouter la fiche</span>
          </Button>
        </div>
      )}
    </section>
  )
}
