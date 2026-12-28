import { sameRecoveryKey } from '@capi/shared/security'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ApiRequestError } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import { confirmRecoveryKey, createRecoveryKey, dataKeyKeys } from './queries'

export type RecoveryKeyStep = 'create' | 'keep' | 'check'

const WRONG_KEY = 'Ce n’est pas la bonne clé.'
const wrongKey = (failure: unknown) =>
  failure instanceof ApiRequestError && failure.status === 400

async function copyKey(recoveryKey: string) {
  try {
    await navigator.clipboard.writeText(recoveryKey)
    toast.success('Copiée')
  } catch {
    toast.error('Copie impossible : notez-la.')
  }
}

/** The key as a small text file, kept by the browser's download. */
function saveKey(recoveryKey: string) {
  const text = `Capi · clé de secours\n\n${recoveryKey}\n`
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'capi-cle-de-secours.txt'
  link.click()
  URL.revokeObjectURL(url)
}

/**
 * The recovery key's three steps (#745), for its sheet and for the
 * welcome's own screen (#1568): make it (a fresh sign-in, asked again when
 * too old: `reauth`), keep it (copy, or a file), type it back. The key is
 * held only in this state, never stored.
 */
export function useRecoveryKey({
  words,
  onKept,
}: {
  /** What a failure reads: « vous » in the sheet, « tu » on the welcome. */
  words: { notMade: string; notChecked: string; kept: string }
  onKept: () => void
}) {
  const queryClient = useQueryClient()
  const [step, setStep] = useState<RecoveryKeyStep>('create')
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [reauth, setReauth] = useState(false)

  async function create() {
    setError(null)
    setPending(true)
    try {
      setRecoveryKey(await createRecoveryKey())
      setStep('keep')
    } catch (failure) {
      if (needsReauth(failure)) setReauth(true)
      else setError(words.notMade)
    } finally {
      setPending(false)
    }
  }

  async function check() {
    if (!recoveryKey) return
    if (!sameRecoveryKey(typed, recoveryKey)) {
      return setError(WRONG_KEY)
    }
    setError(null)
    setPending(true)
    try {
      await confirmRecoveryKey(typed)
      await queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })
      toast.success(words.kept)
      onKept()
    } catch (failure) {
      setError(wrongKey(failure) ? WRONG_KEY : words.notChecked)
    } finally {
      setPending(false)
    }
  }

  return {
    step,
    recoveryKey,
    typed,
    setTyped,
    error,
    pending,
    reauth,
    setReauth,
    create,
    copy: () => (recoveryKey ? copyKey(recoveryKey) : undefined),
    save: () => recoveryKey && saveKey(recoveryKey),
    check,
    /** From one step to another, the last failure forgotten. */
    show: (next: RecoveryKeyStep) => {
      setError(null)
      setStep(next)
    },
    /** Forgotten with its screen: a new one is made next time. */
    forget: () => {
      setStep('create')
      setRecoveryKey(null)
      setTyped('')
      setError(null)
    },
  }
}
