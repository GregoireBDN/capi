import { isPdfFile } from '@capi/shared/import-queue'
import { Check, FolderLock } from 'lucide-react-native'
import { useState } from 'react'
import { fileInVault } from '#/add/queries'
import type { FileDocumentBodyDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { Button } from '#/ui/Button'
import type { ButtonKind } from '#/ui/Button'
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
}: {
  file: PickedFile
  fields: Omit<FileDocumentBodyDto, 'file'>
  onKept?: () => void
  /** `card` on the page itself. */
  kind?: ButtonKind
}) {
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
  return (
    <Button
      kind={kind}
      icon={state === 'kept' ? Check : FolderLock}
      label={state === 'kept' ? 'Dans le coffre' : 'Garder le PDF'}
      busy={state === 'busy'}
      disabled={state === 'kept'}
      onPress={() => void keep()}
    />
  )
}
