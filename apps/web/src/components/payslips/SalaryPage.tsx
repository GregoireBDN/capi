import {
  Alert,
  AnswerFigure,
  AlertTitle,
  Button,
  cn,
  Skeleton,
  wholeEuros,
} from '@capi/ui'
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
import { PillChoice } from '#/components/shared'
import { formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { nameOf, SalaryCalendar } from './SalaryCalendar'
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
  const month = nameOf(latest.payMonth)
  return (
    // « B · Vrai bouton bleu » (2026-12-18): net and gross as two big
    // figures on the page, the bar that says where the gross went, and a
    // real button to open the payslip (the chevron did not read as one).
    <section className="@container space-y-3 px-1" aria-label={month}>
      <p className="text-muted-foreground text-[0.75rem]">
        {month}
        {latest.transaction && (
          <span className="text-chart-delta-good">
            {' · '}
            <CheckIcon
              aria-hidden
              className="inline size-3.5 align-[-0.1em]"
            />{' '}
            arrivé le {formatShortDay(latest.transaction.bookingDate)}
          </span>
        )}
      </p>
      <dl className="flex items-end gap-x-6">
        <BigFigure
          label="Net payé"
          value={formatWholeEuros(latest.netPaidCents)}
          className="text-chart-delta-good"
        />
        <BigFigure
          label="Brut"
          value={formatWholeEuros(latest.grossCents)}
          className="text-muted-foreground"
        />
      </dl>
      <PayTalkBar payslip={latest} />
      <Button className="h-12 w-full gap-2.5" onClick={() => onOpen(latest.id)}>
        <PdfMark />
        Voir la fiche de {month.toLowerCase()}
      </Button>
    </section>
  )
}

/**
 * A small PDF page on the payslip's button (the owner, 2026-12-18: « que
 * le bouton ressemble à un PDF »): a white sheet, its corner folded, a
 * red « PDF » band.
 */
function PdfMark() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 30"
      className="size-[1.6rem]! shrink-0 drop-shadow-sm"
    >
      <path
        d="M2 2.5A2.5 2.5 0 0 1 4.5 0H16l8 8v19.5a2.5 2.5 0 0 1-2.5 2.5h-17A2.5 2.5 0 0 1 2 27.5z"
        fill="white"
      />
      <path d="M16 0v5.5A2.5 2.5 0 0 0 18.5 8H24z" fill="#d7dbe4" />
      <rect x="0" y="15" width="20" height="9" rx="2" fill="#e5383b" />
      <text
        x="10"
        y="21.9"
        textAnchor="middle"
        fontSize="7"
        fontWeight="800"
        fill="white"
        fontFamily="system-ui, sans-serif"
      >
        PDF
      </text>
    </svg>
  )
}

/**
 * One of the two big figures: the narrow face, sized on the page, its
 * thousands gap one the face has (`wholeEuros`).
 */
function BigFigure({
  label,
  value,
  className,
}: {
  label: string
  value: string
  className: string
}) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground text-[0.75rem]">{label}</dt>
      <dd
        className={cn(
          'font-figure text-[min(56px,16cqi)] leading-none whitespace-nowrap',
          className,
        )}
      >
        {wholeEuros(value)}
      </dd>
    </div>
  )
}
