import { router } from 'expo-router'
import { ArrowRightLeft, CloudOff, House } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HomeHeader } from '#/home/HomeHeader'
import { keptOfflineUser } from '#/lib/device'
import { haptic } from '#/lib/haptics'
import { queue, readKept } from '#/lib/offline/phone'
import type { KeptLists } from '#/lib/offline/phone'
import { useTheme } from '#/lib/theme'
import { Screen } from '#/nav/Screen'
import { NothingKept, OfflineHome } from '#/offline/OfflineHome'
import { OfflineOperations } from '#/offline/OfflineOperations'
import { offerKept } from '#/offline/restore'
import { usePending } from '#/offline/use-sender'
import { useServerBack } from '#/offline/use-server-back'
import { Redraw } from '#/ui/Redraw'
import { RoundKey } from '#/ui/RoundKey'
import { barRoom, TabBar } from '#/ui/TabBar'
import type { Place } from '#/ui/TabBar'
import { Toaster } from '#/ui/Toast'

const PLACES: readonly Place[] = [
  { key: 'home', label: 'Accueil', icon: House },
  { key: 'operations', label: 'Opérations', icon: ArrowRightLeft },
]

/** What the phone kept of its last user; null when it reads nothing. */
function useKept(): KeptLists | null | undefined {
  const [kept, setKept] = useState<KeptLists | null>()
  useEffect(() => {
    const userId = keptOfflineUser()
    if (!userId) return setKept(null)
    queue.setOwner(userId)
    void readKept(userId).then((lists) => {
      if (lists) offerKept(lists)
      setKept(lists)
    })
  }, [])
  return kept
}

function add(categoryId?: string) {
  haptic.open()
  router.push({
    pathname: '/ajouter',
    params: categoryId ? { categoryId } : {},
  })
}

/**
 * Capi opened without a network (#1353), as the web app does (#1295, the
 * owner's « Trois boutons, l'essentiel »): Accueil, « + » and Opérations, on
 * what the phone kept. A crossed-out cloud beside the eye says « Hors
 * ligne » (his « En simple icône »); a tap on it, or pulling the page down,
 * asks the server again. Capi opens by itself once it answers.
 */
export default function Offline() {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const kept = useKept()
  const waiting = usePending().length
  const { ask, asking } = useServerBack()
  const [place, setPlace] = useState('home')
  const cloud = (
    <RoundKey
      kind="card"
      label="Hors ligne, réessayer"
      icon={CloudOff}
      onPress={() => {
        haptic.key()
        void ask()
      }}
    />
  )
  if (kept === undefined)
    return <View style={{ flex: 1, backgroundColor: theme.background }} />
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      {kept === null && waiting === 0 ? (
        <NothingKept
          asking={asking}
          onRetry={() => void ask()}
          onAdd={() => add()}
        />
      ) : (
        <Redraw>
          <Screen key={place} onPull={ask}>
            {place === 'home' ? (
              <>
                {/* The tab's name: short enough beside two round keys. */}
                <HomeHeader title="Accueil" beside={cloud} />
                <OfflineHome
                  figures={kept?.figures}
                  waiting={waiting}
                  onAdd={add}
                />
              </>
            ) : (
              <OfflineOperations figures={kept?.figures} beside={cloud} />
            )}
          </Screen>
        </Redraw>
      )}
      <TabBar
        places={PLACES}
        current={place}
        safeBottom={bottom}
        onPlace={(next) => {
          if (next === place) return
          haptic.choice()
          setPlace(next)
        }}
        onAdd={() => add()}
      />
      <Toaster above={barRoom(bottom)} />
    </View>
  )
}
