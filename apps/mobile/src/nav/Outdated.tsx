import Constants, { ExecutionEnvironment } from 'expo-constants'
import { Download, RotateCw } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { Linking } from 'react-native'
import { setOutdated, useOutdated } from '#/lib/contract'
import { coverAgain, COVERS_IN_MS } from '#/lib/opening'
import { queryClient } from '#/lib/queries'
import { Button } from '#/ui/Button'
import { ErrorScreen } from '#/ui/ErrorScreen'

/** Expo Go takes the latest code each time it opens Capi: nothing to install. */
const IN_EXPO_GO =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient

/** TestFlight, where the installed app's next version waits (#1350). */
const UPDATES = 'itms-beta://'

/**
 * The API no longer serves this version of the app (#1500): nothing else is
 * shown, signed in or not, until a newer one is there. What waits on the
 * phone to be sent stays there.
 */
export function Outdated({ children }: { children: ReactNode }) {
  const outdated = useOutdated()
  const [busy, setBusy] = useState(false)
  if (!outdated) return children

  async function again() {
    setBusy(true)
    // The opening's loader comes back over this screen first (#1529).
    coverAgain()
    await new Promise((covered) => setTimeout(covered, COVERS_IN_MS))
    setOutdated(false)
    // Another 426 brings this screen back by itself.
    await queryClient.invalidateQueries().catch(() => undefined)
    setBusy(false)
  }

  return (
    <ErrorScreen
      kind="link"
      title="Mets à jour Capi"
      note={
        IN_EXPO_GO
          ? 'Ferme Capi, puis rouvre-le.'
          : 'Une nouvelle version t’attend.'
      }
    >
      {!IN_EXPO_GO && (
        <Button
          label="Mettre à jour"
          icon={Download}
          onPress={() => void Linking.openURL(UPDATES).catch(() => undefined)}
        />
      )}
      <Button
        label="Réessayer"
        icon={RotateCw}
        kind={IN_EXPO_GO ? 'solid' : 'quiet'}
        onPress={() => void again()}
        busy={busy}
      />
    </ErrorScreen>
  )
}
