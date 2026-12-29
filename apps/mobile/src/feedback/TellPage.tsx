import { FEEDBACK_TEXT_MAX } from '@capi/shared/feedback'
import type { PageFeedbackKind } from '@capi/shared/feedback'
import { EyeOff, ImageOff } from 'lucide-react-native'
import { Image, StyleSheet, View } from 'react-native'
import { PanelPage } from '#/ui/PanelPage'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { KindKeys } from './KindKeys'
import { WordsField } from './WordsField'

const PICTURE_WIDTH = 112

export interface Words {
  kind: PageFeedbackKind
  text: string
}

/** The picture, what it is about, a few words. */
export function TellPage({
  uri,
  ratio,
  words,
  onWords,
  onCover,
}: {
  uri: string | null
  ratio: number
  words: Words
  onWords: (words: Words) => void
  onCover: () => void
}) {
  const theme = useTheme()
  return (
    <PanelPage title="Un retour" foot={100}>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <Picture uri={uri} ratio={ratio} onCover={onCover} />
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
  ratio,
  onCover,
}: {
  uri: string | null
  ratio: number
  onCover: () => void
}) {
  const theme = useTheme()
  const shape = {
    width: PICTURE_WIDTH,
    height: PICTURE_WIDTH / ratio,
    borderRadius: 18,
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
        style={[StyleSheet.absoluteFill, { borderRadius: 18 }]}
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
