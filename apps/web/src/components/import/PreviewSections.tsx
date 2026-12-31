import { formatListDay } from '@capi/shared/calendar'
import { lineTags } from '@capi/shared/statement-line'
import type { LineTag } from '@capi/shared/statement-line'
import { groupByDay } from '@capi/shared/transaction-changes'
import { formatShortDay } from '@capi/shared/statements'
import { formatForeign, effectiveCategoryId } from '@capi/shared/import-preview'
import { Amount, CategoryIcon, IconDisc, ItemRow } from '@capi/ui'
import {
  ArrowLeftRightIcon,
  CalendarClockIcon,
  CircleHelpIcon,
  HandCoinsIcon,
  HandshakeIcon,
  ZapIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { CategoryDto, ImportPreviewDto, ImportPreviewRowDto } from '#/api'
import { DayHeading } from '#/components/transactions'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { formatDate } from './format'
import { ExistingMatch, FixedBadge } from './preview-parts'
import type { AskLine } from './use-line-sheet'

/** Lines in one white card, as a day's in Opérations. */
export const LINES_CARD = 'card-surface rounded-card space-y-0.5 px-1 py-1'

const TAG_ICONS: Record<LineTag['kind'], LucideIcon> = {
  repayment: HandshakeIcon,
  subscription: CalendarClockIcon,
  share: HandCoinsIcon,
  transfer: ArrowLeftRightIcon,
  'one-off': ZapIcon,
}

/** What was said of a line, in blue under its name (#1833). */
function LineTags({ tags }: { tags: LineTag[] }) {
  const Icon = TAG_ICONS[tags[0].kind]
  return (
    <span className="text-primary flex min-w-0 items-center gap-1 font-medium">
      <Icon aria-hidden className="size-[15px] shrink-0" strokeWidth={2.2} />
      <span className="truncate">
        {tags.map(({ label }) => label).join(' · ')}
      </span>
    </span>
  )
}

interface NewRowProps {
  row: ImportPreviewRowDto
  categories: CategoryDto[]
  choices: PreviewChoices
  onLine: AskLine
}

/**
 * A new operation: its category's disc, the merchant, what was said of it,
 * else its category (or « À classer »), the amount; a tap opens its panel.
 */
function NewOperationRow({ row, categories, choices, onLine }: NewRowProps) {
  const categoryId = effectiveCategoryId(row, choices)
  const category = categories.find((c) => c.id === categoryId)
  const tags = lineTags(choices.edits?.[row.lineNumber], {
    amountCents: row.amountCents,
    categoryKind: category?.kind,
  })
  const filed = category?.name ?? 'À classer'
  return (
    <li data-testid={`line-${row.lineNumber}`}>
      <ItemRow
        leading={
          <CategoryIcon
            icon={category?.icon ?? null}
            color={category?.color ?? null}
          />
        }
        title={row.merchant ?? row.rawLabel}
        chevron="none"
        subtitle={
          tags.length > 0 ? (
            <LineTags tags={tags} />
          ) : category ? (
            category.name
          ) : (
            <span className="text-warning-foreground dark:text-warning font-medium">
              À classer
            </span>
          )
        }
        amount={<Amount cents={row.amountCents} className="font-semibold" />}
        aria-label={`Préciser « ${row.rawLabel} » : ${[filed, ...tags.map(({ label }) => label)].join(', ')}`}
        onClick={() => onLine(row)}
      />
    </li>
  )
}

/** The new operations by day as in Opérations, a card a day. */
export function NewOperations({
  rows,
  ...props
}: Omit<NewRowProps, 'row'> & { rows: ImportPreviewRowDto[] }) {
  // As in Opérations: the month is said once the lines span several.
  const manyMonths =
    new Set(rows.map((row) => row.bookingDate.slice(0, 7))).size > 1
  return (
    <div className="space-y-4">
      {groupByDay(rows).map((group) => {
        const heading = formatListDay(group.date, manyMonths)
        return (
          <section key={group.date} aria-label={heading}>
            <DayHeading group={group} heading={heading} />
            <ul className={LINES_CARD}>
              {group.items.map((row) => (
                <NewOperationRow key={row.lineNumber} {...props} row={row} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

/**
 * « Pas dans le relevé »: payments noted by hand the file should have
 * replaced and did not, left to review; a phone capture was maybe declined
 * or cancelled (#1019).
 */
export function MissingPayments({ preview }: { preview: ImportPreviewDto }) {
  const missing = preview.unmatchedManual
  const year = preview.rows[0]?.bookingDate.slice(0, 4)
  return (
    <ul className="space-y-2">
      {missing.map((expense) => (
        <li key={expense.id}>
          <ItemRow
            variant="card"
            leading={
              <IconDisc color="var(--chart-warning)" tone="tint" size="lg">
                <CircleHelpIcon />
              </IconDisc>
            }
            title={expense.rawLabel}
            subtitle={
              expense.captured
                ? `${formatShortDay(expense.bookingDate, year)} · Refusé ?`
                : formatShortDay(expense.bookingDate, year)
            }
            amount={
              expense.foreign ? (
                <span className="font-semibold whitespace-nowrap tabular-nums">
                  {formatForeign(expense.foreign)}
                </span>
              ) : (
                <Amount cents={expense.amountCents} className="font-semibold" />
              )
            }
          />
        </li>
      ))}
    </ul>
  )
}

/** The lines already imported, each with the operation it matches. */
export function StoredLines({
  rows,
  accountId,
}: {
  rows: ImportPreviewRowDto[]
  accountId: string
}) {
  return (
    <ul className={LINES_CARD}>
      {rows.map((row) => (
        <li
          key={row.lineNumber}
          data-testid={`line-${row.lineNumber}`}
          className="space-y-1 px-3 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className="min-w-[7rem] flex-1">
              <p className="truncate text-sm font-medium" title={row.rawLabel}>
                {row.merchant ?? row.rawLabel}
              </p>
              <p className="text-muted-foreground text-xs tabular-nums">
                {formatDate(row.bookingDate)}
              </p>
            </div>
            {row.fixedFrom && <FixedBadge />}
            <Amount cents={row.amountCents} className="ml-auto" />
          </div>
          {row.existing && (
            <ExistingMatch existing={row.existing} accountId={accountId} />
          )}
        </li>
      ))}
    </ul>
  )
}
