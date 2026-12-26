import { useEffect, useState } from 'react'

const NONE: ReadonlySet<string> = new Set()

/**
 * The rows ticked for bulk edits. Selecting is a mode of the list (the
 * owner, 2026-12-26: not a tap on a row's icon): it starts with
 * « Sélectionner » or a long press on a row, where a tap then ticks a row
 * instead of opening it, and ends with « Terminer », the bar's ✕ or the
 * last row unticked. A new list (`listKey`: filters, sort) forgets it.
 */
export function useSelection<T extends { id: string }>(
  items: readonly T[],
  listKey: string,
) {
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState(NONE)
  function stop() {
    setSelecting(false)
    setSelected(NONE)
  }
  useEffect(stop, [listKey])

  const selectedItems = items.filter((item) => selected.has(item.id))
  const all = items.length > 0 && selectedItems.length === items.length
  return {
    selecting,
    selected,
    selectedItems,
    /** The select-all box: every row, some of them or none. */
    state: all ? true : selectedItems.length > 0 && ('indeterminate' as const),
    start: () => setSelecting(true),
    stop,
    /** A long press on a row: the mode starts with that row ticked. */
    startWith(id: string) {
      setSelecting(true)
      setSelected((current) => new Set(current).add(id))
    },
    toggle(id: string, on: boolean) {
      const next = new Set(selected)
      if (on) next.add(id)
      else next.delete(id)
      setSelected(next)
      if (next.size === 0) setSelecting(false)
    },
    selectAll: (on: boolean) =>
      setSelected(on ? new Set(items.map((item) => item.id)) : NONE),
  }
}
