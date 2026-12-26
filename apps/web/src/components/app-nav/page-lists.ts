import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

/** The two lists the owner sorts (#1475): the sidebar's and the Menu's. */
export type ListId = 'bar' | 'menu'
export type PageLists = Record<ListId, string[]>

/** A place in one of the lists: before the row at `index`. */
export interface Slot {
  list: ListId
  index: number
}

/** `lists` with `key` taken out of where it is and put at `slot`. */
export function movePage(lists: PageLists, key: string, slot: Slot): PageLists {
  const without: PageLists = {
    bar: lists.bar.filter((entry) => entry !== key),
    menu: lists.menu.filter((entry) => entry !== key),
  }
  const target = [...without[slot.list]]
  target.splice(Math.max(0, Math.min(slot.index, target.length)), 0, key)
  return { ...without, [slot.list]: target }
}

/** Where `key` is. */
export function slotOf(lists: PageLists, key: string): Slot | null {
  for (const list of ['bar', 'menu'] as const) {
    const index = lists[list].indexOf(key)
    if (index >= 0) return { list, index }
  }
  return null
}

/**
 * Where an arrow key sends `key`: ↑ ↓ one place in its list, ← to the end
 * of the sidebar's, → to the end of the Menu's. `null` when it stays.
 */
export function keySlot(
  lists: PageLists,
  key: string,
  arrow: string,
): Slot | null {
  const at = slotOf(lists, key)
  if (!at) return null
  if (arrow === 'ArrowUp' && at.index > 0) {
    return { list: at.list, index: at.index - 1 }
  }
  if (arrow === 'ArrowDown' && at.index < lists[at.list].length - 1) {
    return { list: at.list, index: at.index + 1 }
  }
  if (arrow === 'ArrowLeft' && at.list === 'menu') {
    return { list: 'bar', index: lists.bar.length }
  }
  if (arrow === 'ArrowRight' && at.list === 'bar') {
    return { list: 'menu', index: lists.menu.length }
  }
  return null
}

type Box = { left: number; top: number; width: number; height: number }

/** The row being dragged: how far, over which place, and where to mark it. */
export interface PageDrag {
  key: string
  dx: number
  dy: number
  slot: Slot
  /** The mark of the place, in the window: a line across the column. */
  mark: Box
}

/** A plain copy: a `DOMRect`'s sides are getters, lost when it is spread. */
function box(el: Element): Box {
  const { left, top, width, height } = el.getBoundingClientRect()
  return { left, top, width, height }
}

/** The list under the pointer: the column it is over, else the nearer one. */
function listAt(columns: Record<ListId, Box>, x: number): ListId {
  const middle = (list: ListId) => columns[list].left + columns[list].width / 2
  return Math.abs(x - middle('bar')) <= Math.abs(x - middle('menu'))
    ? 'bar'
    : 'menu'
}

/** Where the line goes: between the two rows, or at the column's end. */
function markTop(column: Box, before?: Box, after?: Box): number {
  if (before && after) return (before.top + before.height + after.top) / 2
  if (after) return after.top - 5
  if (before) return before.top + before.height + 5
  return column.top
}

/**
 * The place under the pointer: in its column, before the first row whose
 * middle is below it. `rows` are the column's rows without the dragged one.
 */
function placeAt(column: Box, rows: readonly Box[], y: number) {
  const index = rows.filter((row) => row.top + row.height / 2 < y).length
  const before: Box | undefined = index > 0 ? rows[index - 1] : undefined
  const after: Box | undefined = index < rows.length ? rows[index] : undefined
  const top = markTop(column, before, after)
  return { index, mark: { ...column, top: top - 2, height: 4 } }
}

/**
 * Dragging a page's row between and inside the two columns (#1475): the
 * row follows the pointer, a line marks where it will land, the lists
 * change when it is let go.
 */
export function usePageDrag(
  lists: PageLists,
  onMove: (key: string, slot: Slot) => void,
) {
  const columns = useRef<Record<ListId, HTMLElement | null>>({
    bar: null,
    menu: null,
  })
  const rows = useRef(new Map<string, HTMLElement>())
  const [drag, setDrag] = useState<PageDrag | null>(null)
  const live = useRef({ lists, onMove, drag })
  live.current = { lists, onMove, drag }
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  function target(key: string, x: number, y: number) {
    const { bar, menu } = columns.current
    if (!bar || !menu) return null
    const list = listAt({ bar: box(bar), menu: box(menu) }, x)
    const column = columns.current[list]
    if (!column) return null
    const others = live.current.lists[list]
      .filter((entry) => entry !== key)
      .flatMap((entry) => {
        const el = rows.current.get(entry)
        return el ? [box(el)] : []
      })
    const { index, mark } = placeAt(box(column), others, y)
    return { slot: { list, index }, mark }
  }

  function start(key: string, event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0 || live.current.drag) return
    event.preventDefault()
    const from = { x: event.clientX, y: event.clientY }
    const follow = (e: PointerEvent) => {
      const at = target(key, e.clientX, e.clientY)
      if (!at) return
      setDrag({ key, dx: e.clientX - from.x, dy: e.clientY - from.y, ...at })
    }
    const end = (e: PointerEvent) => {
      stop.current?.()
      stop.current = null
      const current = live.current.drag
      setDrag(null)
      if (e.type === 'pointerup' && current) {
        live.current.onMove(key, current.slot)
      }
    }
    window.addEventListener('pointermove', follow)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    stop.current = () => {
      window.removeEventListener('pointermove', follow)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }

  return {
    drag,
    column: (list: ListId) => (el: HTMLElement | null) => {
      columns.current[list] = el
    },
    row: (key: string) => (el: HTMLElement | null) => {
      if (el) rows.current.set(key, el)
      else rows.current.delete(key)
    },
    start,
  }
}
