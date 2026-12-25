import type { ConflictAction } from '@capi/shared/import-preview'
import { router } from 'expo-router'
import type { ImportPreviewRowDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'

export interface DuplicateAsked {
  row: ImportPreviewRowDto
  /** Read from a connected bank, not from a file. */
  fromBank: boolean
  year: string
  onAnswer: (action: ConflictAction) => void
}

let asked: DuplicateAsked | null = null

/** Opens « La même opération ? » as a half panel; `onAnswer` gets the choice. */
export function askDuplicate(request: DuplicateAsked) {
  asked = request
  haptic.open()
  router.push('/doublon')
}

export const duplicateAsked = () => asked
