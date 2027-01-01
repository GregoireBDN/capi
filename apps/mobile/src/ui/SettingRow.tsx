import { ChevronRight, StickyNote, Tag } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { TextInput } from './covered'
import { Disc } from './Disc'
import { Press } from './Press'
import { face, LARGEST_TEXT, T } from './T'
import { Toggle } from './Toggle'

interface SettingProps {
  icon: LucideIcon
  color: string
  /** The colour itself under a white icon: an account. */
  solid?: boolean
  label: string
}

const HEIGHT = 56

/** A line of a form's card: its disc, then what is set. */
export function SettingRow({
  icon,
  color,
  solid,
  children,
}: Pick<SettingProps, 'icon' | 'color' | 'solid'> & { children: ReactNode }) {
  return (
    <View
      style={{
        minHeight: HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
      }}
    >
      <Disc icon={icon} color={color} solid={solid} />
      {children}
    </View>
  )
}

/** On or off, with the phone's own switch. */
export function SwitchRow({
  label,
  value,
  onChange,
  disabled = false,
  ...look
}: SettingProps & {
  value: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  // The whole line answers: the switch alone is under 44 points tall.
  return (
    <Pressable
      accessible={false}
      disabled={disabled}
      onPress={() => {
        haptic.key()
        onChange(!value)
      }}
    >
      <SettingRow {...look}>
        <T size={18} style={{ flex: 1 }}>
          {label}
        </T>
        <Toggle
          label={label}
          value={value}
          disabled={disabled}
          onChange={onChange}
        />
      </SettingRow>
    </Pressable>
  )
}

/** A few words typed in a line of the card. */
export function TextRow({
  label,
  value,
  onChange,
  maxLength,
  ...look
}: SettingProps & {
  value: string
  onChange: (value: string) => void
  maxLength: number
}) {
  const theme = useTheme()
  return (
    <SettingRow {...look}>
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={theme.muted}
        value={value}
        maxLength={maxLength}
        maxFontSizeMultiplier={LARGEST_TEXT}
        returnKeyType="done"
        onChangeText={onChange}
        style={{
          flex: 1,
          minHeight: HEIGHT,
          fontSize: 18,
          fontFamily: face(400),
          color: theme.foreground,
        }}
      />
    </SettingRow>
  )
}

/**
 * The name of what the panel is about (#1707), typed at the end of its line:
 * the badge over the card says it back as it is typed.
 */
export function NameRow({
  value,
  onChange,
  maxLength,
  placeholder,
  color,
  autoFocus,
}: {
  value: string
  onChange: (value: string) => void
  maxLength: number
  /** An example of a name. */
  placeholder: string
  color: string
  autoFocus?: boolean
}) {
  const theme = useTheme()
  return (
    <SettingRow icon={Tag} color={color}>
      <T size={18}>Nom</T>
      <TextInput
        accessibilityLabel="Nom"
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        value={value}
        maxLength={maxLength}
        maxFontSizeMultiplier={LARGEST_TEXT}
        autoFocus={autoFocus}
        returnKeyType="done"
        onChangeText={onChange}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: HEIGHT,
          textAlign: 'right',
          fontSize: 18,
          fontFamily: face(600),
          color: theme.foreground,
        }}
      />
    </SettingRow>
  )
}

/**
 * A note typed in the card (#1708): « Ajouter une note » while there is none,
 * then « Note » over its words, whole, on as many lines as they need. A line
 * with no title was read as Capi's own words.
 */
export function NoteRow({
  value,
  onChange,
  maxLength,
  icon = StickyNote,
  color,
}: {
  value: string
  onChange: (value: string) => void
  maxLength: number
  icon?: LucideIcon
  color: string
}) {
  const theme = useTheme()
  const [typing, setTyping] = useState(false)
  return (
    <SettingRow icon={icon} color={color}>
      <View style={{ flex: 1, paddingVertical: 7 }}>
        {(typing || value !== '') && (
          <T size={15} color={theme.muted}>
            Note
          </T>
        )}
        <TextInput
          accessibilityLabel="Note"
          placeholder="Ajouter une note"
          placeholderTextColor={theme.muted}
          multiline
          scrollEnabled={false}
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          value={value}
          maxLength={maxLength}
          maxFontSizeMultiplier={LARGEST_TEXT}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          onChangeText={onChange}
          style={{
            paddingTop: 0,
            paddingBottom: 0,
            fontSize: 18,
            lineHeight: 24,
            fontFamily: face(400),
            color: theme.foreground,
          }}
        />
      </View>
    </SettingRow>
  )
}

/**
 * What is chosen elsewhere: its name, the value now, and a › when a tap
 * opens the choice. Without `onPress` it only says the value.
 */
export function ValueRow({
  label,
  value,
  amount,
  chosen = false,
  onPress,
  ...look
}: SettingProps & {
  /** A few words; cut with « … » before the name is. */
  value?: string
  /** The value was chosen here, and says so in blue. */
  chosen?: boolean
  /** After the words, never cut. */
  amount?: string
  onPress?: () => void
}) {
  const theme = useTheme()
  const line = (
    <SettingRow {...look}>
      <T size={18} numberOfLines={1} style={{ flexShrink: 0, maxWidth: '60%' }}>
        {label}
      </T>
      <T
        size={18}
        weight={chosen ? 600 : undefined}
        color={chosen ? theme.primary : theme.muted}
        numberOfLines={1}
        style={{ flex: 1, textAlign: 'right' }}
      >
        {value ?? ''}
      </T>
      {amount && (
        <T size={18} color={theme.muted} tabular style={{ marginLeft: -8 }}>
          {amount}
        </T>
      )}
      {onPress && <ChevronRight size={20} color={theme.muted} />}
    </SettingRow>
  )
  if (!onPress) return <View accessible>{line}</View>
  return (
    <Press
      sink={0.98}
      accessibilityLabel={[label, value, amount].filter(Boolean).join(', ')}
      onPress={() => {
        haptic.open()
        onPress()
      }}
    >
      {line}
    </Press>
  )
}
