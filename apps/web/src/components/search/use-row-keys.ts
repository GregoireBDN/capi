import { useState } from 'react'
import type { KeyboardEvent, RefObject } from 'react'

/**
 * A field over its list, driven by the keyboard alone (#1570): ↑ ↓ move the
 * tinted row, Entrée takes it.
 */
export function useRowKeys<T>(
  list: RefObject<HTMLElement | null>,
  rows: readonly T[],
  onEnter: (row: T | undefined) => void,
) {
  const [active, setActive] = useState(0)
  /** -1 when nothing is found. */
  const current = Math.min(active, rows.length - 1)

  function move(by: number) {
    if (rows.length === 0) return
    const next = (current + by + rows.length) % rows.length
    setActive(next)
    list.current
      ?.querySelector(`[data-row="${next}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown') move(1)
    else if (event.key === 'ArrowUp') move(-1)
    else if (event.key === 'Enter') onEnter(rows.at(current))
    else return
    event.preventDefault()
  }

  return { current, setActive, onKeyDown }
}
