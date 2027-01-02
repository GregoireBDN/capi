import { YearCalendar, cn, wholeEuros } from '@capi/ui'
import { CheckIcon, ChevronRightIcon, ClockIcon, PlusIcon } from 'lucide-react'
import type { PayslipDto, PayslipYearDto } from '#/api/types.gen'
import { PillChoice } from '#/components/shared'
import { formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { nameOf } from './SalaryCalendar'

const CARD = 'bg-card rounded-card shadow-[var(--glass-shadow-md)]'

export function CalmPage({
  v, data, month, onOpen, onAdd, onYear,
}: {
  v: string
  data: PayslipYearDto
  month: string | null
  onOpen: (id: string) => void
  onAdd: (m: string) => void
  onYear: (y: number) => void
}) {
  const p = data.payslips.find((x) => x.payMonth === month)
  const byId = new Map(data.payslips.map((x) => [x.id, x]))
  const months = data.months.map((m) => ({ ...m, slip: byId.get(m.payslipId ?? '') }))
  return (
    <div className="space-y-6">
      {p && <Figure p={p} onOpen={() => onOpen(p.id)} />}
      <div className="space-y-4">
        <PillChoice
          label="Année"
          value={data.year ?? data.years[0]}
          options={data.years.slice(0, 4).map((y) => ({ value: y, label: String(y) }))}
          onChange={onYear}
        />
        {v === 'a' && <Grid data={data} months={months} onOpen={onOpen} onAdd={onAdd} />}
        {v === 'b' && <Rows months={months} onOpen={onOpen} onAdd={onAdd} />}
        {v === 'c' && <Columns data={data} months={months} chosen={month} />}
        <Year data={data} />
      </div>
    </div>
  )
}

type M = PayslipYearDto['months'][number] & { slip?: PayslipDto }

function Figure({ p, onOpen }: { p: PayslipDto; onOpen: () => void }) {
  return (
    <section className="px-1">
      <p className="text-muted-foreground text-sm">Net payé</p>
      <div className="flex items-center justify-between gap-2">
        <p className="font-figure text-[56px]">{wholeEuros(formatWholeEuros(p.netPaidCents))}</p>
        <button type="button" onClick={onOpen} className="touch-hitbox text-primary bg-primary/10 flex h-9 shrink-0 items-center gap-1 rounded-full pr-2 pl-3.5 text-sm font-semibold whitespace-nowrap">
          <span className="cap-trim block">La fiche</span>
          <ChevronRightIcon className="size-4" />
        </button>
      </div>
      <div className="text-muted-foreground mt-2 flex items-center gap-1.5 text-sm whitespace-nowrap">
        {p.transaction ? (
          <><CheckIcon className="size-4" /> Reçu le {formatShortDay(p.transaction.bookingDate)}</>
        ) : p.proposedTransaction ? (
          <button type="button" className="text-primary flex items-center gap-1.5 font-semibold">
            <ClockIcon className="size-4" /> Reçu le {formatShortDay(p.proposedTransaction.bookingDate)} ?
          </button>
        ) : (
          <><ClockIcon className="size-4" /> Pas encore reçu</>
        )}
      </div>
    </section>
  )
}

function Grid({ data, months, onOpen, onAdd }: { data: PayslipYearDto; months: M[]; onOpen: (id: string) => void; onAdd: (m: string) => void }) {
  const known = new Map(months.map((m) => [m.month, m]))
  return (
    <div className={cn(CARD, 'px-2 py-4')}>
      <YearCalendar
        label="Salaire par mois"
        plain
        className="gap-y-4 [&_.cap-trim]:text-[0.72rem] [&_.cap-trim]:font-medium [&_.cap-trim]:text-muted-foreground [&_button>span:last-child]:text-[min(0.76rem,23cqi)] [&_.aspect-square]:aspect-[2/1]"
        months={Array.from({ length: 12 }, (_, i) => {
          const month = `${data.year}-${String(i + 1).padStart(2, '0')}`
          const m = known.get(month)
          if (!m) return { month, label: nameOf(month), empty: true, amount: <span className="opacity-0">0</span> }
          if (!m.slip)
            return { month, label: nameOf(month), onSelect: () => onAdd(month), amount: <PlusIcon className="text-primary mx-auto size-4" /> }
          const late = !m.slip.transaction
          return {
            month,
            label: nameOf(month),
            onSelect: () => onOpen(m.slip!.id),
            amount: <span className="flex items-center gap-0.5">{late && <Sign m={m} />}{formatWholeEuros(m.slip.netPaidCents)}</span>,
          }
        })}
      />
    </div>
  )
}

function Sign({ m }: { m: M }) {
  return m.status === 'gap' ? (
    <span className="bg-warning size-1.5 rounded-full" />
  ) : (
    <ClockIcon className="text-muted-foreground size-3" />
  )
}

function Rows({ months, onOpen, onAdd }: { months: M[]; onOpen: (id: string) => void; onAdd: (m: string) => void }) {
  return (
    <ul className={cn(CARD, 'py-1.5')}>
      {[...months].sort((a, b) => b.month.localeCompare(a.month)).map((m) => (
        <li key={m.month}>
          <button
            type="button"
            onClick={() => (m.slip ? onOpen(m.slip.id) : onAdd(m.month))}
            className="flex min-h-11 w-full items-center gap-2 px-4 py-1.5 text-left text-sm"
          >
            <span className="min-w-0 flex-1 truncate font-medium">{nameOf(m.month)}</span>
            {m.slip ? (
              <>
                {!m.slip.transaction && (
                  <Sign m={m} />
                )}
                <span className="font-bold tabular-nums">{formatWholeEuros(m.slip.netPaidCents)}</span>
                <ChevronRightIcon className="text-muted-foreground size-4" />
              </>
            ) : (
              <span className="text-primary flex items-center gap-1 font-semibold"><PlusIcon className="size-4" /> Ajouter</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}

function Columns({ data, months, chosen }: { data: PayslipYearDto; months: M[]; chosen: string | null }) {
  const known = new Map(months.map((m) => [m.month, m]))
  const max = Math.max(1, ...data.payslips.map((x) => x.netPaidCents))
  return (
    <div className={cn(CARD, 'px-3 pt-5 pb-3')}>
      <ol className="flex items-end gap-1">
        {Array.from({ length: 12 }, (_, i) => {
          const month = `${data.year}-${String(i + 1).padStart(2, '0')}`
          const m = known.get(month)
          const on = month === chosen
          const h = m?.slip ? (m.slip.netPaidCents / max) * 130 : 0
          return (
            <li key={month} className="flex flex-1 flex-col items-center gap-2">
              {m && !m.slip ? (
                <PlusIcon className="text-primary size-4" />
              ) : (
                <span
                  className={cn('w-full max-w-7 rounded-md', on ? 'bg-primary' : 'bg-primary/25')}
                  style={{ height: h }}
                />
              )}
              <span className={cn('text-xs', on ? 'text-primary font-bold' : 'text-muted-foreground')}>
                {'JFMAMJJASOND'[i]}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Year({ data }: { data: PayslipYearDto }) {
  const { grossCents, netTaxableCents } = data.totals
  return (
    <dl className={cn(CARD, 'space-y-3 px-4 py-4 text-sm')}>
      {[[`Brut ${data.year}`, grossCents], ['Net imposable', netTaxableCents]].map(([l, c]) => (
        <div key={l} className="flex justify-between">
          <dt>{l}</dt>
          <dd className="font-bold tabular-nums">{formatWholeEuros(c as number)}</dd>
        </div>
      ))}
    </dl>
  )
}
