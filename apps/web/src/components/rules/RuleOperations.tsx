import { CategoryIcon, ItemRow, Skeleton } from '@capi/ui'
import { ArrowRightIcon, CircleHelpIcon, HandIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  CategorizationRuleMatchesDto,
  CategorizationRulePreviewDto,
  CategoryDto,
} from '#/api/types.gen'
import { displayLabel } from '@capi/shared/transaction-labels'
import { SectionTitle } from '#/components/shared'
import { Amount } from '#/components/transactions'
import { formatCalendarDate } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import type { RuleEditor } from './use-rule-editor'

/** Rows shown before « Voir tout », so « Avancé » below stays near. */
const SHOWN = 3

type Changed = CategorizationRulePreviewDto['transactions'][number]
type Matched = CategorizationRuleMatchesDto['transactions'][number]
type Row = (Changed | Matched) & {
  /** Where it goes once saved; undefined = it stays where it is. */
  next?: string | null
  manual?: boolean
}

/**
 * The transactions to show: those saving the rule would move, then those
 * it files already, then the ones another rule or the owner filed.
 */
function operationRows(
  matches: CategorizationRuleMatchesDto | undefined,
  preview: CategorizationRulePreviewDto | undefined,
  categoryId: string,
): Row[] {
  const changed = (preview?.transactions ?? []).map((transaction) => ({
    ...transaction,
    next: transaction.nextCategoryId,
  }))
  const moved = new Set(changed.map((transaction) => transaction.id))
  const others = (matches?.transactions ?? []).filter((t) => !moved.has(t.id))
  return [
    ...changed,
    ...others.filter((t) => t.categoryId === categoryId),
    ...others.filter((t) => t.categoryId !== categoryId),
  ]
}

/** « Opérations »: what the draft catches, and what saving it changes. */
export function RuleOperations({
  editor,
  categories,
}: {
  editor: RuleEditor
  categories: readonly CategoryDto[]
}) {
  const { matches, preview, idle, error, form } = editor
  // Another word starts folded again.
  const [openFor, setOpenFor] = useState<string | null>(null)
  const all = openFor === form.labelPattern
  if (error) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {error}
      </p>
    )
  }
  if (idle) return null
  if (!matches) return <Skeleton aria-hidden className="h-32 w-full" />
  const rows = operationRows(matches, preview, form.categoryId)
  const shown = all ? rows : rows.slice(0, SHOWN)
  const older = matches.total - matches.transactions.length
  return (
    <section aria-labelledby="rule-operations">
      <SectionTitle
        level={3}
        id="rule-operations"
        title="Opérations"
        end={<Counts total={matches.total} changed={preview?.changed ?? 0} />}
      />
      {rows.length > 0 && (
        <div className="card-surface rounded-card px-1 py-1.5">
          <ul>
            {shown.map((row) => (
              <OperationRow key={row.id} row={row} categories={categories} />
            ))}
          </ul>
          {rows.length > shown.length && (
            <button
              type="button"
              onClick={() => setOpenFor(form.labelPattern)}
              className="text-primary focus-visible:ring-ring/50 flex min-h-11 w-full items-center justify-center rounded-full text-sm font-semibold outline-none focus-visible:ring-[3px]"
            >
              Voir tout
            </button>
          )}
          {all && older > 0 && (
            <p className="text-muted-foreground px-2 pb-2 text-xs">
              et {plural(older, 'plus ancienne', 'plus anciennes')}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

/** « 41 sur 12 mois », or « 22 changent » once saving moves some. */
function Counts({ total, changed }: { total: number; changed: number }) {
  return (
    <span
      aria-live="polite"
      className="text-muted-foreground shrink-0 text-sm tabular-nums"
    >
      {changed > 0 ? (
        <span className="text-primary font-semibold">
          {plural(changed, 'change', 'changent')}
        </span>
      ) : (
        <>
          <span className="text-foreground font-semibold">{total}</span> sur 12
          mois
        </>
      )}
    </span>
  )
}

function OperationRow({
  row,
  categories,
}: {
  row: Row
  categories: readonly CategoryDto[]
}) {
  const moves = row.next !== undefined
  return (
    <li>
      <ItemRow
        className="max-[359px]:gap-2"
        leading={
          <span className="flex shrink-0 items-center gap-1">
            {/* On the narrowest phones, only where it goes: the name needs
                the room. */}
            <span className={moves ? 'max-[359px]:sr-only' : undefined}>
              <Filed id={row.categoryId} categories={categories} />
            </span>
            {moves && (
              <>
                <ArrowRightIcon
                  role="img"
                  aria-label="devient"
                  className="text-muted-foreground size-3"
                />
                <Filed id={row.next ?? null} categories={categories} />
              </>
            )}
          </span>
        }
        title={displayLabel(row)}
        subtitle={
          <span className="inline-flex items-center gap-1">
            {formatCalendarDate(row.bookingDate)}
            {row.manual && (
              <HandIcon
                role="img"
                aria-label="classée à la main, ne changera pas"
                className="size-3 shrink-0"
              />
            )}
          </span>
        }
        amount={<Amount cents={row.amountCents} />}
      />
    </li>
  )
}

/** The category a transaction is in: its icon, « ? » when to review. */
function Filed({
  id,
  categories,
}: {
  id: string | null
  categories: readonly CategoryDto[]
}) {
  const category = categories.find((c) => c.id === id)
  return (
    <CategoryIcon
      icon={category?.icon ?? null}
      color={category?.color ?? null}
      fallback={category ? undefined : CircleHelpIcon}
      size="sm"
      label={category?.name ?? 'À revoir'}
    />
  )
}
