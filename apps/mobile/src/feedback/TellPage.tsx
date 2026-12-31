import { FEEDBACK_TEXT_MAX } from '@capi/shared/feedback'
import type { PageFeedbackKind } from '@capi/shared/feedback'
import { EyeOff, ImageOff } from 'lucide-react-native'
import type { ComponentProps, RefObject } from 'react'
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native'
import type { ViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { PanelPage } from '#/ui/PanelPage'
import { backTo, PANEL_ROOM } from '#/ui/PanelTop'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { KindKeys } from './KindKeys'
import { PICTURE_CORNER } from './use-screen-picture'
import { WordsField } from './WordsField'

/** The picture's share of the page's width, as on the web. */
const PICTURE_SHARE = 0.42
const WIDEST_PICTURE = 210
/** What stands around the words: the title, a line, the key. */
const AROUND_WORDS = 268
const FEWEST_WORDS = 112

export interface Words {
  kind: PageFeedbackKind
  text: string
}

/** The picture, what it is about, a few words. */
export function TellPage({
  uri,
  ratio,
  words,
  place,
  landed,
  scroll,
  onWords,
  onCover,
  onBack,
}: {
  uri: string | null
  ratio: number
  words: Words
  /** Where the screen shrinks to, and whether it has. */
  place: RefObject<ViewInstance | null>
  landed: boolean
  /** Whether the page scrolls: else a finger pulls it (`useLeavePull`). */
  scroll: Pick<ComponentProps<typeof PanelPage>, 'still' | 'measures'>
  onWords: (words: Words) => void
  onCover: () => void
  onBack: () => void
}) {
  const theme = useTheme()
  const { width, height } = useWindowDimensions()
  const { top, bottom } = useSafeAreaInsets()
  const small = Math.min(
    (width - 2 * PANEL_ROOM.padding) * PICTURE_SHARE,
    WIDEST_PICTURE,
  )
  const left = height - top - bottom - small / ratio - AROUND_WORDS
  return (
    <PanelPage title="Un retour" back={backTo(onBack)} foot={100} {...scroll}>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <View
          ref={place}
          collapsable={false}
          // The one that moves is over it until then.
          style={{ width: small, opacity: landed ? 1 : 0 }}
        >
          <Picture
            uri={uri}
            size={{ width: small, height: small / ratio }}
            onCover={onCover}
          />
        </View>
        <KindKeys
          value={words.kind}
          onChange={(kind) => onWords({ ...words, kind })}
        />
      </View>
      <WordsField
        label="Raconte-moi"
        placeholder="Raconte-moi…"
        value={words.text}
        maxLength={FEEDBACK_TEXT_MAX}
        minHeight={Math.max(left, FEWEST_WORDS)}
        onChange={(text) => onWords({ ...words, text })}
      />
      <T size={15} color={theme.muted} style={{ textAlign: 'center' }}>
        Montants et noms cachés
      </T>
    </PanelPage>
  )
}

/** The picture, a key to cover more of it. */
function Picture({
  uri,
  size,
  onCover,
}: {
  uri: string | null
  size: { width: number; height: number }
  onCover: () => void
}) {
  const theme = useTheme()
  const shape = {
    ...size,
    borderRadius: PICTURE_CORNER,
    backgroundColor: theme.card,
    boxShadow: theme.shadow,
  }
  if (!uri)
    return (
      <View
        style={{
          ...shape,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        <ImageOff size={22} color={theme.muted} />
        <T size={15} color={theme.muted}>
          Sans image
        </T>
      </View>
    )
  return (
    <Press
      accessibilityLabel="Cacher une partie de l’image"
      onPress={() => {
        haptic.open()
        onCover()
      }}
      style={shape}
    >
      <Image
        source={{ uri }}
        style={[StyleSheet.absoluteFill, { borderRadius: PICTURE_CORNER }]}
      />
      <View
        style={{
          position: 'absolute',
          left: 6,
          right: 6,
          bottom: 6,
          paddingVertical: 6,
          borderRadius: 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        }}
      >
        <EyeOff size={16} color={theme.foreground} />
        <T size={14.5} weight={600} maxFontSizeMultiplier={TIGHT_TEXT}>
          Cacher
        </T>
      </View>
    </Press>
  )
}
