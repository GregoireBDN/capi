import { router } from 'expo-router'
import { Send } from 'lucide-react-native'
import { useCallback, useEffect, useState } from 'react'
import {
  Image,
  Keyboard,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PanelNote } from '#/envelopes/PanelNote'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { CoverPage } from '#/feedback/CoverPage'
import { sendFeedback } from '#/feedback/send'
import { TellPage } from '#/feedback/TellPage'
import type { Words } from '#/feedback/TellPage'
import { useLeavePull } from '#/feedback/use-leave-pull'
import { useScreenPicture } from '#/feedback/use-screen-picture'
import { SurfaceContext, useTheme } from '#/lib/theme'
import { forgetPicture, takenPicture } from '#/nav/page-picture'
import { SaveDock } from '#/ui/KeyboardDock'
import { useUnsaved } from '#/ui/Sheet'
import { usePageFits } from '#/ui/use-page-fits'

/** The screen's picture on its way to its place. */
const MOVING = {
  position: 'absolute',
  left: 0,
  top: 0,
  overflow: 'hidden',
} as const

/**
 * « Un retour » (#1687), for a tester: what was shown as a picture, amounts
 * and names covered, what it is about, a few words, « Envoyer ». The app's
 * one whole page over a panel (the owner, 2026-12-31: a panel over a panel
 * « fait bizarre »): the screen shrinks into its picture, and grows back,
 * under the finger when it is pulled to the right or down.
 */
export default function FeedbackPage() {
  return (
    <SurfaceContext.Provider value="panel">
      <Telling />
    </SurfaceContext.Provider>
  )
}

function Telling() {
  const theme = useTheme()
  const { width, height } = useWindowDimensions()
  const { top } = useSafeAreaInsets()
  const ratio = width / height
  const [{ uri: first, path }] = useState(takenPicture)
  const [uri, setUri] = useState(first)
  const [covering, setCovering] = useState(false)
  const [words, setWords] = useState<Words>({ kind: 'bug', text: '' })
  const said = words.text.trim() !== ''
  const { place, landed, shrink, grow, pulled, styles } =
    useScreenPicture(first)
  const { busy, failure, save } = usePanelSave(useUnsaved(said, grow), grow)
  // The file goes with the page, or once a flat one took its place.
  useEffect(() => () => forgetPicture(uri), [uri])

  const { fits, measures } = usePageFits()
  const leave = useCallback(() => {
    Keyboard.dismiss()
    router.back()
  }, [])
  const pull = useLeavePull(pulled, { asks: said, down: fits, onLeave: leave })

  function back() {
    Keyboard.dismiss()
    // With a few words typed, leaving asks first.
    if (said) router.back()
    else grow(() => router.back())
  }

  return (
    <View style={{ flex: 1 }}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: theme.panel },
          styles.backdrop,
        ]}
      />
      <Animated.View style={[{ flex: 1, paddingTop: top }, styles.around]}>
        {covering && uri ? (
          <CoverPage
            uri={uri}
            ratio={ratio}
            onDone={(flat) => {
              setUri(flat)
              setCovering(false)
            }}
          />
        ) : (
          <GestureDetector gesture={pull}>
            <View collapsable={false} style={{ flex: 1 }}>
              <TellPage
                {...{ uri, ratio, words, place, landed }}
                scroll={{ still: fits, measures }}
                onWords={setWords}
                onCover={() => setCovering(true)}
                onBack={back}
              />
              <SaveDock
                icon={Send}
                label="Envoyer"
                onSave={() =>
                  void save(
                    () => sendFeedback({ ...words, uri, path }),
                    'Merci, c’est envoyé',
                  )
                }
                busy={busy}
                disabled={!said}
                above={<PanelNote>{failure}</PanelNote>}
              />
            </View>
          </GestureDetector>
        )}
      </Animated.View>
      {uri && (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.moving, { width, height }, MOVING]}
        >
          <Image source={{ uri }} onLoad={shrink} style={{ width, height }} />
        </Animated.View>
      )}
    </View>
  )
}
