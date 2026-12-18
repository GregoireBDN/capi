import { Alert, AnswerFigure, AlertTitle, Button, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  BanknoteIcon,
  CheckIcon,
  PencilIcon,
  ReceiptTextIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { PayslipDto, PayslipYearDto } from '#/api/types.gen'
import { PageHeader, PageTile } from '#/components/app-shell'
import { formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { nameOf, SalaryCalendar, YearSteps } from './SalaryCalendar'
import { PayTalkBar, YearBar } from './SalaryBars'
import { PayslipEditor } from './PayslipEditor'
import { PayslipSheet } from './PayslipSheet'
import { SalaryEditor } from './SalaryEditor'
import { payslipsQuery } from './queries'

type Editing =
  | { kind: 'salary'; cents?: number; month?: string }
  | { kind: 'payslip'; payslip?: PayslipDto; month?: string }
  | null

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
        leading={<PageTile icon={<BanknoteIcon />} />}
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
          <YearSteps data={data} onYearChange={onYearChange} />
          <YearBar data={data} />
          <SalaryCalendar
            data={data}
            onOpen={(payslip) => setOpenId(payslip.id)}
            onAdd={(month) => setEditing({ kind: 'payslip', month })}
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
      <AnswerFigure
        label="Salaire prévu"
        value={formatWholeEuros(salary.currentCents)}
        tone={salary.currentCents > 0 ? 'good' : 'neutral'}
      >
        {salary.categoryId && (
          <Button size="sm" variant="secondary" outline onClick={onEditSalary}>
            <PencilIcon /> Modifier
          </Button>
        )}
      </AnswerFigure>
    )
  }
  return (
    <AnswerFigure
      label={`${nameOf(latest.payMonth)} · net payé`}
      value={formatWholeEuros(latest.netPaidCents)}
      tone="good"
      onOpen={() => onOpen(latest.id)}
      openLabel={`${nameOf(latest.payMonth)} : net payé ${formatWholeEuros(latest.netPaidCents)}, ouvrir la fiche`}
    >
      <PayTalkBar payslip={latest}>
        <p className="text-muted-foreground text-sm whitespace-nowrap">
          brut {formatWholeEuros(latest.grossCents)}
          {latest.transaction && (
            <>
              {' · '}
              <CheckIcon
                aria-hidden
                className="inline size-3.5 align-[-0.1em]"
              />{' '}
              {formatShortDay(latest.transaction.bookingDate)}
            </>
          )}
        </p>
      </PayTalkBar>
    </AnswerFigure>
  )
}
