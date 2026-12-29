import Constants, { ExecutionEnvironment } from 'expo-constants'
import { useState } from 'react'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { useMe } from '#/lib/queries'
import { Button } from '#/ui/Button'
import { toastFailed } from '#/ui/Toast'
import { moveProgress } from './progress'
import { addGathered } from './shared-files'

/**
 * Expo Go is not in the iPhone's share sheet, only the installed app is:
 * there, files picked by hand arrive as if another app had shared them, so
 * that a pull request can be tried before its release (#1640).
 */
export function TryShare() {
  const userId = useMe().data?.id
  const [busy, setBusy] = useState(false)
  const expoGo =
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  if (!expoGo || !userId) return null
  const share = async () => {
    haptic.key()
    setBusy(true)
    try {
      const files = await pickFiles('statements')
      await addGathered(userId, files)
      if (files.length > 0) moveProgress({ stage: 'arrival' })
    } catch {
      toastFailed('Pas ajouté, réessaie')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button
      kind="quiet"
      label="Essayer le partage"
      busy={busy}
      onPress={() => void share()}
    />
  )
}
