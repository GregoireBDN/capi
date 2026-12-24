import { NativeSelect, NativeSelectOption } from '@capi/ui'
import type { TransactionSort } from '#/api/types.gen'
import { SORT_LABELS, SORTS } from '@capi/shared/transaction-search'

/**
 * The list's order: in its header from 672px (a phone's is a row of
 * « Filtres », #1262). `undefined` is the default, newest first.
 */
export function SortSelect({
  value,
  onChange,
  className,
}: {
  value: TransactionSort | undefined
  onChange: (sort: TransactionSort | undefined) => void
  className?: string
}) {
  return (
    <NativeSelect
      aria-label="Tri"
      size="sm"
      value={value ?? 'date_desc'}
      onChange={(event) => {
        const next = event.target.value as TransactionSort
        onChange(next === 'date_desc' ? undefined : next)
      }}
      className={className}
    >
      {SORTS.map((option) => (
        <NativeSelectOption key={option} value={option}>
          {SORT_LABELS[option]}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
