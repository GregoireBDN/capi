import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

/**
 * The owner's rule for a title's ‹ › keys (2026-12-18, #1206): big at the
 * end of the title's row while the title keeps one line beside them, under
 * the title (small, beside the month) as soon as both don't fit. A rule of
 * the width, not of the page: a short title on a wide screen keeps its big
 * keys, a long one on a phone drops them under.
 */
const TrailingUnderContext = createContext(false)

export const TrailingUnderProvider = TrailingUnderContext.Provider

/** True when the keys sit under the title: they draw small (`MonthTitleKeys`). */
export function useTrailingUnder(): boolean {
  return useContext(TrailingUnderContext)
}

/** A fraction of a pixel of rounding never moves the keys. */
const ROUNDING = 0.5

function sumOthers(row: HTMLElement): number {
  const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0
  let width = 0
  for (const child of Array.from(row.children)) {
    if (!(child instanceof HTMLElement) || child.tagName === 'H1') continue
    if (child.offsetWidth > 0) width += child.offsetWidth + gap
  }
  return width
}

/**
 * Whether `PageHeader`'s trailing keys go under the title. It measures the
 * title on one line (a hidden copy, `measure`) against the room the title's
 * column has beside the keys, so the answer is the same in both places and
 * never flips back and forth.
 */
export function useTrailingFit(enabled: boolean, title: string) {
  const column = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const measure = useRef<HTMLSpanElement>(null)
  const keys = useRef<HTMLDivElement>(null)
  const keysWidth = useRef(0)
  const [under, setUnder] = useState(false)
  const underNow = useRef(under)
  underNow.current = under

  useLayoutEffect(() => {
    if (!enabled) return
    const box = column.current
    const outer = box?.parentElement
    if (!box || !outer) return
    const check = () => {
      if (!measure.current || !row.current) return
      const gap = Number.parseFloat(getComputedStyle(outer).columnGap) || 0
      // Beside the title the keys are in the row; remember how wide.
      if (keys.current) keysWidth.current = keys.current.offsetWidth + gap
      const room = box.clientWidth - (underNow.current ? keysWidth.current : 0)
      const needed = measure.current.offsetWidth + sumOthers(row.current)
      setUnder(needed > room + ROUNDING)
    }
    check()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(check)
    observer.observe(outer)
    observer.observe(row.current ?? outer)
    // jsdom has no font loading.
    if ('fonts' in document) void document.fonts.ready.then(check)
    return () => observer.disconnect()
  }, [enabled, title])

  return { under: enabled && under, column, row, measure, keys }
}
