import { useEffect, useState } from 'react'
import { SECOND_MS } from '@capi/shared/durations'

const EVERY_MS = 10 * SECOND_MS
const TIMEOUT_MS = 5 * SECOND_MS

async function serverAnswers(): Promise<boolean> {
  try {
    const answer = await fetch('/api/health', {
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    return answer.ok
  } catch {
    return false
  }
}

/**
 * Whether the server answers again, asked while the page is in front;
 * `onBack` is called each time it does.
 */
export function useServerBack(onBack: () => void): boolean {
  const [back, setBack] = useState(false)
  useEffect(() => {
    let stopped = false
    async function check() {
      if (document.visibilityState === 'hidden') return
      if (navigator.onLine === false) return setBack(false)
      const answers = await serverAnswers()
      if (stopped) return
      setBack(answers)
      if (answers) onBack()
    }
    const run = () => void check()
    const timer = setInterval(run, EVERY_MS)
    window.addEventListener('online', run)
    document.addEventListener('visibilitychange', run)
    return () => {
      stopped = true
      clearInterval(timer)
      window.removeEventListener('online', run)
      document.removeEventListener('visibilitychange', run)
    }
  }, [onBack])
  return back
}
