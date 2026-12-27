import { useEffect, useState } from 'react'
import {
  NO_SELECTION,
  selectFrom,
  startSelecting,
  tickAll,
  tickRow,
} from '@capi/shared/transaction-selection'

/**
 * The rows ticked for bulk edits. Selecting is a mode of the list (the
 * owner, 2026-12-26: not a tap on a row's icon): it starts with
 * « Sélectionner » or a long press on a row, where a tap then ticks a row
 * instead of opening it, and ends with « Terminer », the bar's ✕ or the
 * last row unticked. A new list (`listKey`: filters, sort) forgets it.
 * The rules are the phone app's too (`@capi/shared/transaction-selection`).
 */
export function useSelection<T extends { id: string }>(
  items: readonly T[],
  listKey: string,
) {
  const [selection, setSelection] = useState(NO_SELECTION)
  const { selecting, selected } = selection
  const stop = () => setSelection(NO_SELECTION)
  useEffect(stop, [listKey])

  const selectedItems = items.filter((item) => selected.has(item.id))
  const all = items.length > 0 && selectedItems.length === items.length
  return {
    selecting,
    selected,
    selectedItems,
    /** The select-all box: every row, some of them or none. */
    state: all ? true : selectedItems.length > 0 && ('indeterminate' as const),
    start: () => setSelection(startSelecting),
    stop,
    /** A long press on a row: the mode starts with that row ticked. */
    startWith: (id: string) =>
      setSelection((current) => selectFrom(current, id)),
    toggle: (id: string, on: boolean) =>
      setSelection((current) => tickRow(current, id, on)),
    selectAll: (on: boolean) =>
      setSelection((current) =>
        tickAll(
          current,
          items.map((item) => item.id),
          on,
        ),
      ),
  }
}
