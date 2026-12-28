import {
  VAULT_FLY_CURVE,
  VAULT_FLY_GAP_MS,
  VAULT_FLY_MS,
  VAULT_FLY_SCALE,
  VAULT_FOLDER_MOUTH,
  VAULT_FOLDER_TOP,
  flyTilt,
  justArrived,
} from '@capi/shared/vault-folder'

let saidYesAt: number | null = null
let folderTop: number | null = null

/**
 * The vault just said yes: the open vault that follows plays the flight,
 * out of the folder where it was on the screen (`top`).
 */
export function markVaultYes(top: number | null) {
  saidYesAt = Date.now()
  folderTop = top
}

/** How far under `root`'s top the folder was when the vault said yes. */
export function folderTopIn(root: HTMLElement): number {
  return folderTop === null
    ? VAULT_FOLDER_TOP
    : folderTop - root.getBoundingClientRect().top
}

export function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Whether the open vault shown now follows a yes, motion allowed. */
export function vaultJustOpened(): boolean {
  return (
    typeof window !== 'undefined' &&
    justArrived(saidYesAt, Date.now()) &&
    !reducedMotion()
  )
}

/**
 * The open vault's blocks (`data-fly`) fly out of the folder's mouth to
 * their places, one after the other, small and tilted at first (the owner's
 * « Dossier », 2026-12-28: the sheets become the folders).
 */
export function flyOut(root: HTMLElement) {
  const box = root.getBoundingClientRect()
  const fromX = box.left + box.width / 2
  const fromY = box.top + folderTopIn(root) + VAULT_FOLDER_MOUTH
  root.querySelectorAll<HTMLElement>('[data-fly]').forEach((block, index) => {
    const at = block.getBoundingClientRect()
    const dx = fromX - (at.left + at.width / 2)
    const dy = fromY - (at.top + at.height / 2)
    block.animate(
      [
        {
          opacity: 0,
          transform: `translate(${dx}px, ${dy}px) scale(${VAULT_FLY_SCALE}) rotate(${flyTilt(index)}deg)`,
        },
        { opacity: 1, offset: 0.35 },
        { opacity: 1, transform: 'none' },
      ],
      {
        duration: VAULT_FLY_MS,
        delay: index * VAULT_FLY_GAP_MS,
        easing: `cubic-bezier(${VAULT_FLY_CURVE.join(',')})`,
        fill: 'backwards',
      },
    )
  })
}
