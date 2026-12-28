import { sameRecoveryKey } from '@capi/shared/security'
import { useState } from 'react'
import { useFresh } from '#/auth/use-fresh'
import { haptic } from '#/lib/haptics'
import { ApiError } from '#/lib/session-fetch'
import { toast } from '#/ui/Toast'
import { confirmRecoveryKey, createRecoveryKey } from './security-queries'

export type RecoveryKeyStep = 'create' | 'keep' | 'check'

const WRONG_KEY = 400

/**
 * The recovery key's three steps (#745), for its panel and for the
 * welcome's own screen (#1568): make it (a sign-in of the last five
 * minutes, asked when older: `fresh.stale`), keep it, type it back. The key
 * is held only in this state, never stored.
 */
export function useRecoveryKey(kept = 'Clé de secours rangée') {
  const [step, setStep] = useState<RecoveryKeyStep>('create')
  const [key, setKey] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [failure, setFailure] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const fresh = useFresh(() => setFailure('Clé pas créée, réessaie'))
  const make = () => {
    setFailure(null)
    void fresh.run(async () => {
      setKey(await createRecoveryKey())
      haptic.done()
      setStep('keep')
    })
  }
  /** True once the key typed back is the right one: it is kept. */
  async function check(): Promise<boolean> {
    if (!key) return false
    if (!sameRecoveryKey(typed, key)) {
      haptic.refused()
      setFailure('Ce n’est pas la bonne clé')
      return false
    }
    setFailure(null)
    setChecking(true)
    try {
      await confirmRecoveryKey(typed)
      haptic.done()
      toast({ text: kept })
      return true
    } catch (error) {
      haptic.refused()
      setFailure(
        error instanceof ApiError && error.status === WRONG_KEY
          ? 'Ce n’est pas la bonne clé'
          : 'Pas vérifiée, réessaie',
      )
      setChecking(false)
      return false
    }
  }
  return {
    step,
    key,
    typed,
    setTyped,
    failure,
    checking,
    fresh,
    make,
    check,
    /** From one step to another, the last failure forgotten. */
    show: (next: RecoveryKeyStep) => {
      setFailure(null)
      setStep(next)
    },
  }
}
