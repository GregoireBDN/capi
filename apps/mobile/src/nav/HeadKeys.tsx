import { router, usePathname } from 'expo-router'
import { Eye, EyeOff, MessageCircleWarning, Search } from 'lucide-react-native'
import { useContext } from 'react'
import type { ComponentProps } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { toggleDiscreet } from '#/lib/device'
import { useDiscreet } from '#/lib/discreet'
import { haptic } from '#/lib/haptics'
import { useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { RoundKey } from '#/ui/RoundKey'
import { toast } from '#/ui/Toast'
import { HeadStateContext } from './head-slot'
import { tellAbout } from './page-picture'

/**
 * A disc of the header: white and raised on the page, flat and pale once
 * the header has folded on its own ground.
 */
export function HeadDisc({ fold }: { fold: SharedValue<number> }) {
  const theme = useTheme()
  const raised = useAnimatedStyle(() => ({ opacity: 1 - fold.value }))
  const flat = useAnimatedStyle(() => ({ opacity: fold.value }))
  const disc = [StyleSheet.absoluteFill, { borderRadius: 99 }]
  return (
    <>
      <Animated.View
        style={[
          disc,
          { backgroundColor: theme.card, boxShadow: theme.shadow },
          raised,
        ]}
      />
      <Animated.View style={[disc, { backgroundColor: theme.headKey }, flat]} />
    </>
  )
}

function HeadKey(props: Omit<ComponentProps<typeof RoundKey>, 'kind'>) {
  const state = useContext(HeadStateContext)
  if (!state) return <RoundKey kind="card" {...props} />
  return (
    <View>
      <HeadDisc fold={state.fold} />
      <RoundKey {...props} />
    </View>
  )
}

/**
 * The testers' key (#1687, the owner's choice, 2026-12-29: « en haut, près
 * de la loupe »), on every page; nobody else has it.
 */
export function FeedbackKey() {
  const me = useMe()
  const path = usePathname()
  if (!me.data?.testerSince) return null
  return (
    <HeadKey
      label="Faire un retour"
      icon={MessageCircleWarning}
      onPress={() => void tellAbout(path)}
    />
  )
}

/** The search that finds anything (#1570), from every page, before the eye. */
export function SearchKey() {
  return (
    <HeadKey
      label="Rechercher"
      icon={Search}
      onPress={() => {
        haptic.open()
        router.push('/rechercher')
      }}
    />
  )
}

/** The eye: open while the amounts show, crossed while they are hidden. */
export function DiscreetKey() {
  const discreet = useDiscreet()
  return (
    <HeadKey
      label={discreet ? 'Afficher les montants' : 'Masquer les montants'}
      icon={discreet ? EyeOff : Eye}
      onPress={() => {
        haptic.key()
        // It may still say an amount.
        toast(null)
        toggleDiscreet()
      }}
    />
  )
}
