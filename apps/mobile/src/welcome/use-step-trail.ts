import { useEffect, useRef } from 'react'
import type { AddTrail } from '#/crypto/add/AddCrypto'

/**
 * Says how deep a step is in its own screens (#1954), and its way back from
 * there: the swipe from the edge goes through them first.
 */
export function useStepTrail(
  onTrail: (trail: AddTrail | null) => void,
  depth: number,
  back: () => void,
) {
  const last = useRef(back)
  useEffect(() => {
    last.current = back
  })
  useEffect(() => {
    onTrail({ depth, back: () => last.current() })
    return () => onTrail(null)
  }, [onTrail, depth])
}
