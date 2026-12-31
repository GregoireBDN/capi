import { router, usePathname } from 'expo-router'
import { Eye, EyeOff, Search, Settings } from 'lucide-react-native'
import { useContext } from 'react'
import type { ComponentProps } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { toggleDiscreet } from '#/lib/device'
import { useDiscreet } from '#/lib/discreet'
import { haptic } from '#/lib/haptics'
import { isExample } from '#/lib/example'
import { isSettingsPage } from '#/lib/pages'
import { useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { RoundKey } from '#/ui/RoundKey'
import { toast } from '#/ui/Toast'
import { HeadStateContext } from './head-slot'
import { openSettings } from './settings-way'

/**
 * A disc of the header, white and raised: on the page, then on the folded
 * header's own ground, nearly as light, where its edge is crisper.
 */
export function HeadDisc({ fold }: { fold: SharedValue<number> }) {
  const theme = useTheme()
  const whole = useAnimatedStyle(() => ({ opacity: 1 - fold.value }))
  const folded = useAnimatedStyle(() => ({ opacity: fold.value }))
  const disc = [StyleSheet.absoluteFill, { borderRadius: 99 }]
  const onPage = { backgroundColor: theme.card, boxShadow: theme.shadow }
  const onHead = { backgroundColor: theme.headKey, boxShadow: theme.keyShadow }
  return (
    <>
      <Animated.View style={[disc, onPage, whole]} />
      <Animated.View style={[disc, onHead, folded]} />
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

/** None in « Voir un exemple » (#1538): the settings are the user's own. */
export const useHasSettingsKey = () => !isExample(useMe().data)

/**
 * Réglages, beside the eye on every page (the owner, 2026-12-31: « en haut à
 * droite, tout le temps »), in blue on the settings pages.
 */
export function SettingsKey() {
  const theme = useTheme()
  const pathname = usePathname()
  return (
    <HeadKey
      label="Réglages"
      icon={Settings}
      ink={isSettingsPage(pathname) ? theme.primary : undefined}
      onPress={() => {
        haptic.open()
        openSettings(pathname)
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
