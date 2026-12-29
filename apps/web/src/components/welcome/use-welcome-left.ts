import { useCallback, useEffect, useRef } from 'react'
import { welcomeLeftAt } from '@capi/shared/usage-recorder'
import type { WelcomeStep } from '@capi/shared/welcome'
import { beforeUsageHides, usageBlocked } from '#/lib/usage'

/**
 * On which screen a tester leaves the welcome (#1523): « Passer » (the
 * returned function), or Capi going behind. Going to the bank for one's
 * statement looks the same, so it counts once a screen, and the admin reads
 * it only for someone who has not gone further since.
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
