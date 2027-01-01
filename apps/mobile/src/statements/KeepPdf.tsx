import { isPdfFile } from '@capi/shared/import-queue'
import { Check, FolderLock } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator } from 'react-native'
import { fileInVault } from '#/add/queries'
import type { FileDocumentBodyDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import type { ButtonKind } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { toastFailed } from '#/ui/Toast'
import type { PickedFile } from '#/lib/pick-files'

/**
 * « Garder le PDF » (#789, #793): the file goes to the vault, sealed there
 * even while the vault is closed. Nothing without the documents module.
 */
export function KeepPdf({
  file,
  fields,
  onKept,
  kind = 'quiet',
  row = false,
}: {
  file: PickedFile
  fields: Omit<FileDocumentBodyDto, 'file'>
  onKept?: () => void
  /** `card` on the page itself. */
  kind?: ButtonKind
  /** A white card of its own, among others, instead of a key. */
  row?: boolean
}) {
  const theme = useTheme()
  const documents = useModules()('documents')
  const [state, setState] = useState<'idle' | 'busy' | 'kept'>('idle')
  if (!documents || !isPdfFile(file)) return null
  const keep = async () => {
    setState('busy')
    try {
      await fileInVault(file, fields)
      haptic.done()
      setState('kept')
      onKept?.()
    } catch {
      haptic.refused()
      setState('idle')
      toastFailed('Pas rangé dans le coffre, réessaie')
    }
  }
  const kept = state === 'kept'
  const icon = kept ? Check : FolderLock
  const label = kept ? 'Dans le coffre' : 'Garder le PDF'
  if (row)
    return (
      <Row
        card
        picks
        leading={<Disc icon={icon} color={theme.primary} size={42} />}
        title={label}
        trailing={
          state === 'busy' && <ActivityIndicator color={theme.primary} />
        }
        onPress={state === 'idle' ? () => void keep() : undefined}
      />
    )
  return (
    <Button
      kind={kind}
      icon={icon}
      label={label}
      busy={state === 'busy'}
      disabled={kept}
      onPress={() => void keep()}
    />
  )
}
