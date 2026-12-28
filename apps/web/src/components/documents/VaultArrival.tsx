import {
  VAULT_FLY_MS,
  VAULT_LEAVE_DELAY_MS,
  VAULT_LEAVE_MS,
} from '@capi/shared/vault-folder'
import { useLayoutEffect, useRef, useState } from 'react'
import { VaultFolder } from './VaultFolder'
import { flyOut, folderTopIn, vaultJustOpened } from './vault-flight'

/**
 * The open vault right after the yes (the owner's « Dossier », 2026-12-28):
 * the folder, drawn where it was (`ghost`, over a `relative` `root`), sinks
 * away while the blocks marked `data-fly` fly out of it to their places.
 * Any other time, nothing.
 */
export function useVaultArrival() {
  const root = useRef<HTMLDivElement>(null)
  const [leaving, setLeaving] = useState(vaultJustOpened)
  const [top, setTop] = useState<number | null>(null)
  useLayoutEffect(() => {
    if (!leaving || !root.current) return
    setTop(folderTopIn(root.current))
    const stop = flyOut(root.current)
    const done = setTimeout(
      () => setLeaving(false),
      VAULT_LEAVE_DELAY_MS + VAULT_LEAVE_MS + VAULT_FLY_MS,
    )
    return () => {
      clearTimeout(done)
      stop()
    }
  }, [leaving])
  const ghost = leaving && top !== null && (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
      style={{ paddingTop: top }}
    >
      <VaultFolder phase="leaving" />
    </div>
  )
  return { root, ghost }
}
