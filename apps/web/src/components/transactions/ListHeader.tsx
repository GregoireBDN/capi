import { Button, Checkbox } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import type { TransactionSort } from '#/api/types.gen'
import { plural } from '@capi/shared/plural'
import { SortSelect } from './SortSelect'

interface ListHeaderProps {
  total: number
  reviewing: boolean
  /** The select-all box: every row, some of them or none. */
  selection: boolean | 'indeterminate'
  onSelectAll: (on: boolean) => void
  /** A refetch is running (not the next page). */
  updating: boolean
  /** « Tout valider », while every row to review has a category. */
  onValidateAll?: () => void
  busy: boolean
  sort: TransactionSort | undefined
  onSortChange: (sort: TransactionSort | undefined) => void
}

/**
 * The list's header (#327), from 672px: the select-all box in the column of
 * the rows' icons, the count, then the sort. On a phone the list starts with
 * its days (E, 2026-12-15): the sort is in « Filtres », a row is selected by
 * its icon, the count is read out only, « Tout valider » stays.
 */
export function ListHeader({
  total,
  reviewing,
  selection,
  onSelectAll,
  updating,
  onValidateAll,
  busy,
  sort,
  onSortChange,
}: ListHeaderProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 @[672px]:gap-x-3 @[672px]:px-3 @[672px]:py-1">
      <div className="flex min-w-0 items-center gap-2">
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
        <p
          className="sr-only text-sm font-medium @[672px]:not-sr-only @[672px]:flex @[672px]:min-h-11 @[672px]:items-center"
          aria-live="polite"
        >
          {reviewing
            ? plural(total, 'opération à revoir', 'opérations à revoir')
            : plural(total, 'opération')}
        </p>
      </div>
      {updating && (
        <span className="text-muted-foreground hidden text-xs @[672px]:inline">
          Mise à jour…
        </span>
      )}
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2 @[672px]:min-w-[12rem]">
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
