import { Button, Checkbox } from '@capi/ui'
import { CheckIcon, ListChecksIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { TransactionSort } from '#/api/types.gen'
import { SortSelect } from './SortSelect'

interface ListHeaderProps {
  total: number
  reviewing: boolean
  /** Rows are being selected: the select-all box and « Terminer » show. */
  selecting: boolean
  /** « Sélectionner » starts selecting, « Terminer » ends it. */
  onSelectingChange: (on: boolean) => void
  /** The select-all box: every row, some of them or none. */
  selection: boolean | 'indeterminate'
  onSelectAll: (on: boolean) => void
  /** A refetch is running (not the next page). */
  updating: boolean
  /** « Tout valider », while every row to review has a category. */
  onValidateAll?: () => void
  busy: boolean
  /** The sum of what a search or a filter lists (`FilterSum`). */
  sum?: ReactNode
  sort: TransactionSort | undefined
  onSortChange: (sort: TransactionSort | undefined) => void
}

/**
 * The list's header (#327), one line from 672px (the owner, 2026-12-26: a
 * « Somme » line over a « Tout sélectionner » line read poor): the count
 * and a filter's sum, then « Sélectionner », a pale blue key (the owner, 2026-12-26), and the sort; once selecting,
 * the select-all box in the column of the rows' icons first, and
 * « Terminer ». On a phone the list starts with its days (E,
 * 2026-12-15): the sort is in « Filtres », a long press on a row starts
 * selecting, the count stays, « Tout valider » stays.
 */
export function ListHeader({
  total,
  reviewing,
  selecting,
  onSelectingChange,
  selection,
  onSelectAll,
  updating,
  onValidateAll,
  busy,
  sum,
  sort,
  onSortChange,
}: ListHeaderProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 @[672px]:gap-x-3 @[672px]:px-3 @[672px]:py-1">
      {/* Narrow, the sum goes under the count. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 @[672px]:gap-x-2">
        {selecting && (
          <>
            <span className="hidden size-8 shrink-0 items-center justify-center @[672px]:flex">
              <Checkbox
                id="transactions-select-all"
                checked={selection}
                onCheckedChange={(checked) => onSelectAll(checked === true)}
              />
            </span>
            <label
              htmlFor="transactions-select-all"
              className="sr-only text-sm @[672px]:not-sr-only"
            >
              Tout sélectionner
            </label>
            <span
              aria-hidden
              className="text-muted-foreground hidden @[672px]:inline"
            >
              ·
            </span>
          </>
        )}
        <OperationCount total={total} reviewing={reviewing} />
        {sum && (
          <span
            aria-hidden
            className="text-muted-foreground hidden @[672px]:inline"
          >
            ·
          </span>
        )}
        {sum}
      </div>
      {updating && (
        <span className="text-muted-foreground hidden text-xs @[672px]:inline">
          Mise à jour…
        </span>
      )}
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2 @[672px]:min-w-[12rem]">
        <Button
          size="sm"
          variant="primary"
          outline
          iconStart={selecting ? undefined : <ListChecksIcon />}
          className="hidden shrink-0 @[672px]:inline-flex"
          onClick={() => onSelectingChange(!selecting)}
        >
          {selecting ? 'Terminer' : 'Sélectionner'}
        </Button>
        {onValidateAll && (
          <Button
            size="sm"
            variant="success"
            outline
            iconStart={<CheckIcon />}
            disabled={busy}
            className="shrink-0"
            onClick={onValidateAll}
          >
            Tout valider
          </Button>
        )}
        <SortSelect
          value={sort}
          onChange={onSortChange}
          className="hidden w-auto min-w-0 @[672px]:block @[672px]:flex-none"
        />
      </div>
    </div>
  )
}

/**
 * How many rows the list holds, the number on its own pale blue disc (the
 * owner, 2026-12-29: the plain grey-looking line was sad).
 */
function OperationCount({
  total,
  reviewing,
}: {
  total: number
  reviewing: boolean
}) {
  const word = total > 1 ? 'opérations' : 'opération'
  const after = reviewing ? ' à revoir' : ''
  return (
    <p
      data-slot="operation-count"
      className="flex min-h-11 items-center text-sm font-semibold whitespace-nowrap"
      aria-live="polite"
    >
      <span className="sr-only">{`${total} ${word}${after}`}</span>
      <span aria-hidden className="flex items-center gap-2">
        <span className="text-primary flex h-[34px] min-w-[34px] items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--primary)_14%,var(--card))] px-2 text-[16px] font-bold tabular-nums">
          {total}
        </span>
        {word}
        {after}
      </span>
    </p>
  )
}
