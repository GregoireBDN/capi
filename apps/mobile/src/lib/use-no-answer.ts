import * as Network from 'expo-network'
import { useEffect, useState } from 'react'
import { noAnswerOf } from './no-answer'
import type { NoAnswer } from './no-answer'

/** `server` until the phone answers: the screen never waits for it. */
export function useNoAnswer(): NoAnswer {
  const [why, setWhy] = useState<NoAnswer>('server')
  useEffect(() => {
    let shown = true
    const read = () =>
      Network.getNetworkStateAsync()
        .then((state) => shown && setWhy(noAnswerOf(state)))
        .catch(() => undefined)
    void read()
    const heard = Network.addNetworkStateListener((state) =>
      setWhy(noAnswerOf(state)),
    )
    return () => {
      shown = false
      heard.remove()
    }
  }, [])
  return why
}
