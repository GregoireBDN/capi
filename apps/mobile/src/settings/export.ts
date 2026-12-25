import { File, Paths } from 'expo-file-system'
import { isAvailableAsync, shareAsync } from 'expo-sharing'
import { ORIGIN, jar } from '#/lib/api-client'
import { queryClient } from '#/lib/queries'
import { exportSummaryQuery } from './queries'

/** The API's refusal of a download, by the number in the phone's own error. */
const FORBIDDEN = /\b403\b/

/** The sign-in is too old for the archive: the password first. */
export const exportNeedsSignIn = (error: unknown): boolean =>
  error instanceof Error && FORBIDDEN.test(error.message)

/**
 * « Télécharger le zip » (#548): the archive goes to the phone's share sheet
 * (Fichiers, AirDrop, a mail), then its copy in the app's cache is deleted.
 * Nothing of it stays on the phone unless the owner saves it somewhere.
 */
export async function shareExport() {
  // Read first: it renews the session if it has to, which a download cannot.
  await queryClient.fetchQuery({ ...exportSummaryQuery, staleTime: 0 })
  const file = await File.downloadFileAsync(
    `${ORIGIN}/api/data-export`,
    new File(Paths.cache, 'capi.zip'),
    { idempotent: true, headers: jar ? { cookie: jar.header() } : undefined },
  )
  try {
    if (!(await isAvailableAsync())) throw new Error('no share sheet')
    await shareAsync(file.uri, {
      mimeType: 'application/zip',
      UTI: 'public.zip-archive',
      dialogTitle: 'Mes données Capi',
    })
  } finally {
    file.delete()
  }
}
