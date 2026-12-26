import { Button, Checkbox } from '@capi/ui'
import { CheckIcon, ListChecksIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { TransactionSort } from '#/api/types.gen'
import { plural } from '@capi/shared/plural'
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
 * selecting, the count is read out only, « Tout valider » stays.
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
      <div className="flex min-w-0 items-center gap-2">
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
        <p
          className="sr-only text-sm font-medium @[672px]:not-sr-only @[672px]:flex @[672px]:min-h-11 @[672px]:items-center"
          aria-live="polite"
        >
          {reviewing
            ? plural(total, 'opération à revoir', 'opérations à revoir')
            : plural(total, 'opération')}
        </p>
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
