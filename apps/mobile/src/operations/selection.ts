import { useSyncExternalStore } from 'react'
import {
  NO_SELECTION,
  selectFrom,
  tickRow,
} from '@capi/shared/transaction-selection'
import type { Selection } from '@capi/shared/transaction-selection'

/**
 * The operations ticked to be changed at once (#1510). The web page's rules
 * (`@capi/shared/transaction-selection`): a long press on a row starts it,
 * a tap then ticks or unticks a row, and the bar's ✕ or the last row
 * unticked ends it. Kept here so the list's rows and its bar read the same.
 */
let selection: Selection = NO_SELECTION
const listeners = new Set<() => void>()

function set(next: Selection) {
  selection = next
  listeners.forEach((listener) => listener())
}

/** A long press on a row. */
export const selectRow = (id: string) => set(selectFrom(selection, id))

/** A tap on a row while selecting. */
export const tick = (id: string, on: boolean) => set(tickRow(selection, id, on))

/** A change the server refused: its rows are ticked again. */
export const selectAgain = (ids: readonly string[]) =>
  set({ selecting: ids.length > 0, selected: new Set(ids) })

export function stopSelecting() {
  if (selection !== NO_SELECTION) set(NO_SELECTION)
}

export const useSelection = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => selection,
    () => selection,
  )
