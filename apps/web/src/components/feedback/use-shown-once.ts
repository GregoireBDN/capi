import { useEffect } from 'react'
import { FEEDBACK_TAB } from '@capi/shared/feedback-tab'

const SEEN = 'capi.feedback-tab-seen'

/** A browser that keeps nothing is never shown it at each page. */
function wasSeen(): boolean {
  try {
    return localStorage.getItem(SEEN) !== null
  } catch {
    return true
  }
}

function keepSeen() {
  try {
    localStorage.setItem(SEEN, '1')
  } catch {
    // Nothing to do: `wasSeen` answers yes there.
  }
}

/**
 * The first time a tester has the tab on this device, it stretches by itself
 * for a moment: those who signed up before it was explained see it too.
 */
export function useShownOnce(go: (to: 0 | 1) => void) {
  useEffect(() => {
    if (wasSeen()) return
    const { after, during } = FEEDBACK_TAB.shows
    let timer = window.setTimeout(() => {
      go(1)
      keepSeen()
      timer = window.setTimeout(() => go(0), during)
    }, after)
    return () => window.clearTimeout(timer)
  }, [go])
}
