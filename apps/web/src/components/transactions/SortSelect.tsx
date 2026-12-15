import { NativeSelect, NativeSelectOption } from '@capi/ui'
import type { TransactionSort } from '#/api/types.gen'
import { SORT_LABELS, SORTS } from './search'

/**
 * The list's order: in its header from 672px, in « Filtres » on a phone
 * (Opérations in E, 2026-12-15). `undefined` is the default, newest first.
 */
export function SortSelect({
  value,
  onChange,
  id,
  className,
}: {
  value: TransactionSort | undefined
  onChange: (sort: TransactionSort | undefined) => void
  /** With a visible label; « Tri » is read out otherwise. */
  id?: string
  className?: string
}) {
  return (
    <NativeSelect
      id={id}
      aria-label={id ? undefined : 'Tri'}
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
