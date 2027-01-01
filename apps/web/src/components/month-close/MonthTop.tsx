import { AnswerFigure, cn, textOn } from '@capi/ui'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  LockIcon,
  PiggyBankIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { MonthPeriodDto, MonthReportDto } from '#/api/types.gen'
import { barTextSize } from '#/components/amount'
import { PeriodPill } from '#/components/month'
import { formatWholeEuros } from '@capi/shared/money'
import { monthAnswer } from '@capi/shared/month-answer'
import type { MonthPart } from '@capi/shared/month-answer'

/**
 * The month's answer (#1900, the owner, 2027-01-01: « comme Abonnements »):
 * what was set aside out of the income as the page's big figure, and one
 * thick bar, what was spent pale and what was kept in full blue. Read from
 * the report, so a closed month shows its frozen figures.
 */
export function MonthTop({
  report,
  period,
  state,
  children,
}: {
  report: MonthReportDto
  period: MonthPeriodDto
  /** Level with the label: « Clôturé » once it is. */
  state: ReactNode
  /** Under the bar: the month's question to an assistant. */
  children?: ReactNode
}) {
  const { label, value, beside, parts } = monthAnswer(report)
  return (
    <AnswerFigure
      aria-label="Le mois en bref"
      className="px-1"
      label={
        <span className="flex min-h-7 items-center justify-between gap-3">
          {label}
          {state}
        </span>
      }
      value={value}
      beside={beside}
      pill={<PeriodPill period={period} />}
    >
      {parts.length > 0 && <MonthBar parts={parts} />}
      {/* As wide as the bar and the cards, past the figure's margins. */}
      {children && <div className="-mx-1">{children}</div>}
    </AnswerFigure>
  )
}

const ICONS: Record<MonthPart['key'], LucideIcon> = {
  spent: ArrowUpRightIcon,
  earned: ArrowDownLeftIcon,
  saved: PiggyBankIcon,
  taken: PiggyBankIcon,
}

/** Two blues; amber, never red, for what came from the savings. */
const LOOKS: Record<MonthPart['key'], { fill: string; ink: string }> = {
  spent: {
    fill: 'color-mix(in srgb, var(--primary) 25%, var(--background))',
    ink: 'var(--foreground)',
  },
  earned: {
    fill: 'color-mix(in srgb, var(--primary) 25%, var(--background))',
    ink: 'var(--foreground)',
  },
  saved: { fill: 'var(--primary)', ink: textOn('var(--primary)') },
  taken: { fill: 'var(--chart-over)', ink: textOn('var(--chart-over)') },
}

/** Around a part's amount, its icon included, in px. */
const AROUND = 44

/** Abonnements' thick bar (#1878), cut in two. The app's is in `MonthTop`. */
function MonthBar({ parts }: { parts: readonly MonthPart[] }) {
  const amounts = parts.map((part) => formatWholeEuros(part.cents))
  return (
    // As wide as the cards under it.
    <div className="@container -mx-1">
      <ul
        data-slot="month-bar"
        className="flex h-[52px] gap-[4px] font-semibold whitespace-nowrap tabular-nums"
        style={{ fontSize: barTextSize(amounts, 17, AROUND) }}
      >
        {parts.map(({ key, cents, label }, index) => {
          const Icon = ICONS[key]
          const { fill, ink } = LOOKS[key]
          return (
            <li
              key={key}
              className={cn(
                'flex min-w-max items-center gap-[0.35em] rounded-[12px] px-[0.9em] first:rounded-l-[18px] last:rounded-r-[18px]',
                index > 0 && 'justify-center',
              )}
              style={{
                flex: `${cents} 1 0%`,
                backgroundColor: fill,
                color: ink,
              }}
            >
              <Icon aria-hidden className="size-[1.15em] shrink-0" />
              <span className="sr-only">{label} </span>
              {amounts[index]}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** « Clôturé », level with the label once the month is closed. */
export function ClosedBadge() {
  return (
    <span className="bg-primary/15 text-primary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold">
      <LockIcon aria-hidden className="size-[0.65rem]" />
      Clôturé
    </span>
  )
}
