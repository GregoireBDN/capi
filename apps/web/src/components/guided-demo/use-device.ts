import type { DemoDevice } from '@capi/shared/guided-demo'
import { useSyncExternalStore } from 'react'

/** Room for Capi as on a computer, and a mouse to use it with. */
const COMPUTER = '(min-width: 768px) and (hover: hover)'

function subscribe(onChange: () => void) {
  const query = window.matchMedia(COMPUTER)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** What the demo draws: the kind of device it is watched on. Null on the server. */
export const useDevice = (): DemoDevice | null =>
  useSyncExternalStore(
    subscribe,
    () => (window.matchMedia(COMPUTER).matches ? 'computer' : 'phone'),
    () => null,
  )
