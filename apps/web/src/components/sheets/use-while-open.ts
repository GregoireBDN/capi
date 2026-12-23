import { useRef } from 'react'

/**
 * What a panel shows, kept as it was while the panel slides out: its caller
 * forgets the row as it closes, and the title would change on the way.
 */
export function useWhileOpen<T>(open: boolean, value: T): T {
  const shown = useRef(value)
  if (open) shown.current = value
  return shown.current
}
