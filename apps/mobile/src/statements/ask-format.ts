import { router } from 'expo-router'
import type {
  CsvInspectionDto,
  ImportDetailDto,
  ImportProfileDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import type { PickedFile } from '#/lib/pick-files'

export interface FormatAsked {
  file: PickedFile
  accountId: string
  /** The file as the API sees it: its columns, its first line, its guesses. */
  inspection: CsvInspectionDto
  /** The name proposed for a new format (the account's bank). */
  defaultName?: string
  /** The saved format the file was read with, to change (#433). */
  profile?: ImportProfileDto
  /** The file read with the format just saved. */
  onPreview: (detail: ImportDetailDto) => void
}

let asked: FormatAsked | null = null

/** Opens « Nouveau format » or « Changer le format » as a half panel. */
export function askFormat(request: FormatAsked) {
  asked = request
  haptic.open()
  router.push('/format')
}

export const formatAsked = () => asked
