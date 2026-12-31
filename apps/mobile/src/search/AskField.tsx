import { ArrowUp, MessageCirclePlus, Search } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { TextInputProps } from 'react-native'
import Animated, { ZoomIn } from 'react-native-reanimated'
import { ASSISTANT_QUESTION_MAX } from '@capi/shared/ask-capi'
import { NEW_CONVERSATION } from '@capi/shared/conversation'
import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T, TIGHT_TEXT } from '#/ui/T'

const ASK_CAPI = 'Demander à Capi'
export const FIELD = 56
const KEY = 40
/** In the folded header: as high as its keys. */
const SMALL_FIELD = 40

/** The white pill: the panel's fields and the home screen's way to them. */
export function FieldPill({
  small = false,
  children,
}: {
  small?: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const height = small ? SMALL_FIELD : FIELD
  return (
    <View
      style={{
        height,
        borderRadius: height / 2,
        paddingLeft: small ? 13 : 18,
        paddingRight: 8,
        gap: small ? 8 : 12,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: small ? theme.headKey : theme.card,
        boxShadow: small ? theme.keyShadow : theme.shadow,
      }}
    >
      <Search size={small ? 18 : 21} color={theme.primary} />
      {children}
    </View>
  )
}

/**
 * The one field of the panel (#1670): what is typed searches as it goes,
 * the arrow and the keyboard's own key ask. The words are never kept. Once
 * a conversation has begun, the disc before it starts another.
 */
export function AskField({
  onAsk,
  onRestart,
  ...props
}: TextInputProps & {
  onAsk: () => void
  /** Left out when there is no conversation to leave. */
  onRestart?: () => void
}) {
  const theme = useTheme()
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {onRestart && (
        <Animated.View entering={ZoomIn.duration(200)}>
          <Press
            sink={0.9}
            accessibilityLabel={NEW_CONVERSATION}
            onPress={onRestart}
            style={{
              width: FIELD,
              height: FIELD,
              borderRadius: FIELD / 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.card,
              boxShadow: theme.shadow,
            }}
          >
            <MessageCirclePlus size={24} color={theme.primary} />
          </Press>
        </Animated.View>
      )}
      <View style={{ flex: 1 }}>
        <FieldPill>
          <TextInput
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
        </FieldPill>
      </View>
    </View>
  )
}

/**
 * The home screen's way to the assistant and the search (#1670, the
 * owner's « Un champ en haut », 2026-12-29), drawn as the panel's field.
 * `small`: its copy in the folded header (#1869).
 */
export function AskCapiKey({ small = false }: { small?: boolean }) {
  const theme = useTheme()
  // On the narrowest phones, one word beside the header's keys.
  const short = useWindowDimensions().width < 360 && small
  return (
    <Press
      sink={0.98}
      hitSlop={small ? 4 : undefined}
      accessibilityLabel={ASK_CAPI}
      onPress={() => {
        haptic.open()
        router.push('/rechercher')
      }}
    >
      <FieldPill small={small}>
        <T
          size={small ? 16 : 18}
          color={theme.muted}
          numberOfLines={1}
          maxFontSizeMultiplier={small ? TIGHT_TEXT : undefined}
          style={{ flexShrink: 1 }}
        >
          {short ? 'Demander' : ASK_CAPI}
        </T>
      </FieldPill>
    </Press>
  )
}
