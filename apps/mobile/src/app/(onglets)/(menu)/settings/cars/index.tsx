import { SETTING_ICONS } from '#/settings/setting-pages'
import { View } from 'react-native'
import { useFuelShares } from '#/cars/queries'
import { Share } from '#/cars/Share'
import { Start } from '#/cars/Start'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ToCome } from '#/nav/ToCome'
import { LoadError } from '#/ui/LoadError'
import { radii } from '#/lib/tokens'

/** Réglages › Voitures (#963): fuel shared with someone. */
export default function Cars() {
  const off = moduleOff('/settings/cars', useModules())
  return off ? <ToCome path="/settings/cars" /> : <Page />
}

function Page() {
  const theme = useTheme()
  const shares = useFuelShares()
  if (shares.isError && !shares.data)
    return (
      <LoadError
        error={shares.error}
        busy={shares.isFetching}
        onRetry={() => void shares.refetch()}
      />
    )
  const share = shares.data?.shares.at(0)
  return (
    <Screen>
      <PageHeader
        title="Voitures"
        icon={SETTING_ICONS.cars}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      {!shares.data && (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 190,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {/* Its own state follows the share: a mode saved elsewhere redraws. */}
      {share && <Share key={share.id} share={share} />}
      {shares.data && !share && <Start />}
    </Screen>
  )
}
