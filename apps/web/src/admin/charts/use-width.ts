import { useLayoutEffect, useRef, useState } from 'react'

/**
 * The width a chart really has, so its marks keep their size; `first` until
 * it is laid out (server, tests).
 */
export function useWidth(first: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(first)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const read = () => setWidth(node.clientWidth || first)
    read()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(read)
    watch.observe(node)
    return () => watch.disconnect()
  }, [first])
  return [ref, width] as const
}
