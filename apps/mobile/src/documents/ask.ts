import type { DocumentKind } from '@capi/shared/documents'
import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'
import type { PickedFile } from '#/lib/pick-files'

export interface FilingAsked {
  file: PickedFile
  /** The folder whose + was tapped. */
  kind?: DocumentKind
}

let asked: FilingAsked | null = null

/** Opens « Ranger le PDF » on a file just chosen; nothing is sent yet. */
export function askFiling(request: FilingAsked) {
  asked = request
  haptic.open()
  router.push('/document')
}

export const filingAsked = () => asked
