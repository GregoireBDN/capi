import { Check, ChevronLeft, ChevronRight } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'

/**
 * A page of a crypto half panel: its title, ‹ back to the page before when
 * there is one, a few muted words, then its cards and keys.
 */
export function PanelPage({
  title,
  heading,
  about,
  onBack,
  foot = 60,
  children,
}: {
  title: string
  /** The title drawn another way than its plain words (a name in colour). */
  heading?: ReactNode
  about?: string
  onBack?: () => void
  /** Room left under the last block: more over a dock of keys. */
  foot?: number
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <ScrollView
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 18,
        paddingTop: 30,
        paddingBottom: foot,
        gap: 16,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {onBack && (
          <RoundKey
            kind="card"
            label="Retour"
            icon={ChevronLeft}
            onPress={() => {
              haptic.key()
              onBack()
            }}
          />
        )}
        <T
          size={22}
          weight={600}
          accessibilityRole="header"
          accessibilityLabel={title}
          style={{ flex: 1 }}
        >
          {heading ?? title}
        </T>
      </View>
      {about && (
        <T size={16} color={theme.muted} style={{ paddingHorizontal: 6 }}>
          {about}
        </T>
      )}
      {children}
    </ScrollView>
  )
}

/**
 * The round mark at the end of an answer (#1524): empty, or filled with a
 * check once chosen. The answer's disc stays the same either way.
 */
function ChosenMark({ chosen, color }: { chosen: boolean; color: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: chosen ? color : 'transparent',
        borderWidth: chosen ? 0 : 2,
        borderColor: theme.track,
      }}
    >
      {chosen && <Check size={16} strokeWidth={3} color="#fff" />}
    </View>
  )
}

/**
 * One answer among a few, on its own white card (the owner's « B · Cartes »,
 * #1282): with an icon, a large disc in its colour, the name, a few words,
 * and once chosen a ring of that colour and a round check at its end.
 */
export function AnswerKey({
  label,
  hint,
  icon,
  color,
  chosen,
  chevron = icon !== undefined,
  disabled = false,
  onPress,
}: {
  label: string
  hint?: string
  icon?: LucideIcon
  /** Its colour; the primary without one. */
  color?: string
  /** One of a set of which one is chosen: said and drawn as a radio. */
  chosen?: boolean
  /** A tap moves on: the card ends with ›. */
  chevron?: boolean
  disabled?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const tone = color ?? theme.primary
  return (
    <Press
      sink={0.98}
      disabled={disabled}
      accessibilityRole={chosen === undefined ? undefined : 'radio'}
      accessibilityState={
        chosen === undefined ? undefined : { checked: chosen, disabled }
      }
      onPress={onPress}
    >
      <Card
        style={{
          minHeight: icon ? 72 : 60,
          gap: 14,
          borderRadius: 24,
          paddingVertical: 12,
          paddingHorizontal: icon ? 14 : 16,
          flexDirection: 'row',
          alignItems: 'center',
          opacity: disabled ? 0.5 : 1,
          boxShadow: chosen
            ? `inset 0 0 0 2px ${tone}, ${theme.shadow}`
            : theme.shadow,
        }}
      >
        {icon && <Disc icon={icon} color={tone} size={48} />}
        <View style={{ flex: 1, gap: 2 }}>
          <T size={icon ? 18 : undefined} weight={600} numberOfLines={2}>
            {label}
          </T>
          {hint && (
            <T size={15.5} color={theme.muted}>
              {hint}
            </T>
          )}
        </View>
        {chevron ? (
          <ChevronRight size={20} color={theme.muted} />
        ) : (
          chosen !== undefined && <ChosenMark chosen={chosen} color={tone} />
        )}
      </Card>
    </Press>
  )
}

/** A field under its name, said once: the field's own words are an example. */
export function Named({
  name,
  children,
}: {
  name: string
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 6 }}>
      <T
        size={16}
        weight={500}
        color={theme.muted}
        style={{ paddingHorizontal: 6 }}
      >
        {name}
      </T>
      {children}
    </View>
  )
}

/** Why a save was refused, said aloud over the keys. */
export function Refused({ text }: { text: string | null }) {
  const theme = useTheme()
  if (!text) return null
  return (
    <T
      size={16}
      weight={500}
      color={theme.destructive}
      accessibilityRole="alert"
      style={{ textAlign: 'center' }}
    >
      {text}
    </T>
  )
}
