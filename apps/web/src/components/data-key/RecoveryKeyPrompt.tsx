import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { dataKeyQuery } from './queries'
import { RecoveryKeySheet } from './RecoveryKeySheet'

const LATER_KEY = 'capi.recovery-key-later'

function putOffThisVisit(): boolean {
  try {
    return sessionStorage.getItem(LATER_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Asks for the recovery key (#745) until it is typed back: once per visit
 * (« Plus tard » lasts until the browser tab is closed), as soon as the
 * session holds the data key. Hard to skip on purpose (ADR 0011): a lost
 * password without it loses the encrypted text.
 */
export function RecoveryKeyPrompt({ email }: { email: string }) {
  const status = useQuery(dataKeyQuery)
  const [open, setOpen] = useState(false)
  const needed =
    !!status.data?.unlocked && status.data.recoveryKey !== 'confirmed'

  useEffect(() => {
    if (needed && !putOffThisVisit()) setOpen(true)
  }, [needed])

  if (!needed) return null
  return (
    <RecoveryKeySheet
      open={open}
      onOpenChange={setOpen}
      email={email}
      onLater={() => {
        try {
          sessionStorage.setItem(LATER_KEY, '1')
        } catch {
          // Blocked storage: it simply comes back on the next page load.
        }
      }}
    />
  )
}
