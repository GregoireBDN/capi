import { Redirect } from 'expo-router'
import { Route } from 'lucide-react-native'
import { View } from 'react-native'
import { Habits } from '#/cars/Habits'
import { useFuelShares } from '#/cars/queries'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ToCome } from '#/nav/ToCome'
import { LoadError } from '#/ui/LoadError'

/** Réglages › Voitures › Trajets habituels (« Au km », #964). */
export default function Trips() {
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
  if (shares.data && !share) return <Redirect href="/settings/cars" />
  return (
    <Screen>
      <PageHeader
        title="Trajets habituels"
        icon={Route}
        back={{ label: 'Voitures', href: '/settings/cars' }}
      />
      {share ? (
        <Habits share={share} />
      ) : (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 190,
            borderRadius: 30,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
    </Screen>
  )
}
