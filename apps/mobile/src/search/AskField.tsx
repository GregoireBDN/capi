import { ArrowUp, Search } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { TextInput, View } from 'react-native'
import type { TextInputProps } from 'react-native'
import { ASSISTANT_QUESTION_MAX } from '@capi/shared/ask-capi'
import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { face, LARGEST_TEXT, T } from '#/ui/T'

const ASK_CAPI = 'Demander à Capi'
export const FIELD = 56
const KEY = 40

/** The white pill, the panel's field and the home screen's way to it. */
function Pill({ children }: { children: ReactNode }) {
  const theme = useTheme()
  return (
    <View
      style={{
        height: FIELD,
        borderRadius: FIELD / 2,
        paddingLeft: 18,
        paddingRight: 8,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <Search size={21} color={theme.primary} />
      {children}
    </View>
  )
}

/**
 * The one field of the panel (#1670): what is typed searches as it goes,
 * the arrow and the keyboard's own key ask. The words are never kept.
 */
export function AskField({
  onAsk,
  ...props
}: TextInputProps & { onAsk: () => void }) {
  const theme = useTheme()
  return (
    <Pill>
      <TextInput
        autoFocus
        accessibilityLabel="Demander à Capi ou rechercher"
        placeholder={ASK_CAPI}
        placeholderTextColor={theme.muted}
        maxLength={ASSISTANT_QUESTION_MAX}
        maxFontSizeMultiplier={LARGEST_TEXT}
        autoCorrect={false}
        returnKeyType="send"
        submitBehavior="submit"
        onSubmitEditing={onAsk}
        style={{
          flex: 1,
          minWidth: 0,
          height: FIELD,
          fontSize: 18,
          fontFamily: face(400),
          color: theme.foreground,
        }}
        {...props}
      />
      <Press
        sink={0.9}
        hitSlop={4}
        accessibilityLabel="Demander"
        onPress={onAsk}
        style={{
          width: KEY,
          height: KEY,
          borderRadius: KEY / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
        }}
      >
        <ArrowUp size={21} color={theme.onPrimary} />
      </Press>
    </Pill>
  )
}

/**
 * The home screen's way to the assistant and the search (#1670, the
 * owner's « Un champ en haut », 2026-12-29), drawn as the panel's field.
 */
export function AskCapiKey() {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityLabel={ASK_CAPI}
      onPress={() => {
        haptic.open()
        router.push('/rechercher')
      }}
    >
      <Pill>
        <T size={18} color={theme.muted}>
          {ASK_CAPI}
        </T>
      </Pill>
    </Press>
  )
}
