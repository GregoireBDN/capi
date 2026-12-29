import { welcomeLeftAt } from '@capi/shared/usage-recorder'
import type { WelcomeStep } from '@capi/shared/welcome'
import { useCallback, useEffect, useRef } from 'react'
import { beforeUsageHides, usageBlocked } from '#/lib/usage'

/**
 * On which screen a tester leaves the welcome (#1681), as on the web:
 * « Passer » (the returned function), or Capi going behind, once a screen.
 */
export function useWelcomeLeft(step: WelcomeStep): () => void {
  const told = useRef(new Set<WelcomeStep>())
  const left = useCallback(() => {
    if (told.current.has(step)) return
    told.current.add(step)
    usageBlocked(welcomeLeftAt(step))
  }, [step])
  useEffect(() => beforeUsageHides(left), [left])
  return left
}
