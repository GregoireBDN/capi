import { offersRecoveryKey } from '@capi/shared/security'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { welcomeStillAway } from '#/lib/welcome-resume'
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
 * « Plus tard », on the sheet or on the welcome's own screen (#1568): not
 * asked again until the browser tab is closed.
 */
export function putOffRecoveryKey() {
  try {
    sessionStorage.setItem(LATER_KEY, '1')
  } catch {
    // Blocked storage: it simply comes back on the next page load.
  }
}

/**
 * Asks for the recovery key (#745) until it is typed back: once per visit
 * (« Plus tard » lasts until the browser tab is closed), as soon as the
 * session holds the data key. Hard to skip on purpose (ADR 0011): a lost
 * password without it loses the encrypted text. Never over the welcome
 * (#1568), which is drawn without the shell this lives in, nor on a page
 * the welcome was left for and comes back from: a new account sees it on
 * the first page after the welcome.
 */
export function RecoveryKeyPrompt({ email }: { email: string }) {
  const status = useQuery(dataKeyQuery)
  const [open, setOpen] = useState(false)
  // Opened once: closed by its cross, it stays closed on the next pages.
  const opened = useRef(false)
  const pathname = useLocation({ select: (location) => location.pathname })
  const dataKey = status.data
  const needed = !!dataKey?.unlocked && dataKey.recoveryKey !== 'confirmed'

  // Asked again on each page: the welcome may have been waiting on the last.
  useEffect(() => {
    const offered = opened.current || putOffThisVisit()
    const welcome = welcomeStillAway()
    if (!offersRecoveryKey({ dataKey, offered, welcome })) return
    opened.current = true
    setOpen(true)
  }, [dataKey, pathname])

  if (!needed) return null
  return (
    <RecoveryKeySheet
      open={open}
      onOpenChange={setOpen}
      email={email}
      onLater={putOffRecoveryKey}
    />
  )
}
