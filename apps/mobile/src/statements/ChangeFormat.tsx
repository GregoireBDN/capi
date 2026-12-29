import { uploadErrorMessage } from '@capi/shared/import-errors'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import type { ImportDetailDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { TextLink } from '#/ui/TextLink'
import { toastFailed } from '#/ui/Toast'
import { askFormat } from './ask-format'
import { formatsQuery, inspectFile, refusal, removeImport } from './queries'
import { importReplaced, queuedFile } from './queue'

/**
 * « Changer le format » under a preview read with a saved format (#433),
 * while this session still holds its file: the format's panel opens on its
 * columns; once saved the file is read again, this preview is dropped and
 * the new one takes its place.
 */
export function ChangeFormat({
  detail,
  disabled,
}: {
  detail: ImportDetailDto
  disabled: boolean
}) {
  const formats = useQuery({
    ...formatsQuery,
    enabled: detail.source === 'csv_profile',
  })
  const [busy, setBusy] = useState(false)
  const file = queuedFile(detail.id)
  const profile = formats.data?.find(({ id }) => id === detail.profileId)
  if (detail.source !== 'csv_profile' || !file || !profile) return null
  const open = async () => {
    setBusy(true)
    try {
      const inspection = await inspectFile(file)
      askFormat({
        file,
        accountId: detail.accountId,
        inspection,
        profile,
        onPreview: (next) => {
          // The preview read with the old columns is dropped: only the
          // new one waits.
          void removeImport(detail.id).catch(() => undefined)
          importReplaced(detail.id, next)
          router.replace(`/import/${next.id}`)
        },
      })
    } catch (failure) {
      haptic.refused()
      toastFailed(uploadErrorMessage(refusal(failure)))
    } finally {
      setBusy(false)
    }
  }
  return (
    <TextLink
      label="Changer le format"
      disabled={disabled || busy}
      onPress={() => void open()}
    />
  )
}
