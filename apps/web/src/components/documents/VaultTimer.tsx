import { vaultTimeLeft } from '@capi/shared/documents'
import { useEffect, useState } from 'react'

/** « 4:59 » until the vault closes, ticking; refreshes the status at 0. */
export function VaultTimer({
  openUntil,
  onClosed,
}: {
  openUntil: string
  onClosed: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const { seconds: left, text } = vaultTimeLeft(openUntil, now)
  useEffect(() => {
    if (left === 0) onClosed()
  }, [left, onClosed])
  return <span className="tabular-nums">{text}</span>
}
