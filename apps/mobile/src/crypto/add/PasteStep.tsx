import { NEVER_THE_PHRASE, pastedAddress } from '@capi/shared/crypto-address'
import { ADDRESS_FAMILY_WORDS } from '@capi/shared/crypto-places'
import type { AddressFamily, CryptoPlace } from '@capi/shared/crypto-places'
import { getStringAsync } from 'expo-clipboard'
import {
  CircleAlert,
  CircleCheck,
  ClipboardPaste,
  Lock,
} from 'lucide-react-native'
import { useRef } from 'react'
import type { Ref } from 'react'
import { View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { useInk } from '#/steps/ink'
import { Card } from '#/ui/Card'
import { TextInput } from '#/ui/covered'
import { Press } from '#/ui/Press'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'

/** What the phone lets Capi read of what was copied, on a tap. */
const readClipboard = () =>
  getStringAsync().then(
    (text) => text.trim(),
    () => '',
  )

/**
 * The wallet's public address pasted (#1954): what it is, said at once,
 * then it is followed. A secret one is stopped here, never sent.
 */
export function PasteStep({
  place,
  family,
  value,
  onChange,
  busy,
  failure,
  onDone,
  onBack,
}: {
  place: CryptoPlace
  family: AddressFamily
  value: string
  onChange: (value: string) => void
  busy: boolean
  failure: string | null
  onDone: () => void
  onBack: () => void
}) {
  const ink = useInk()
  const field = useRef<TextInputInstance>(null)
  const said = pastedAddress(value)
  const words = failure ? ({ tone: 'wrong', text: failure } as const) : said
  return (
    <AddPage
      title={place.name}
      mark={<PlaceMark place={place} />}
      onBack={onBack}
      next={{
        label: 'Continuer',
        disabled: said?.tone !== 'ok',
        busy,
        onPress: onDone,
      }}
    >
      <Card style={{ padding: 16, gap: 12 }}>
        <T weight={600}>{`Ton adresse ${ADDRESS_FAMILY_WORDS[family].name}`}</T>
        <AddressField
          ref={field}
          family={family}
          value={value}
          onChange={onChange}
        />
        <PasteKey
          onPaste={(text) => {
            if (text) onChange(text)
            else field.current?.focus()
          }}
        />
        <AddressWords words={words} />
      </Card>
      <View
        style={{
          gap: 8,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Lock size={18} color={ink.text} />
        <T size={17} weight={600} color={ink.text}>
          {NEVER_THE_PHRASE}
        </T>
      </View>
    </AddPage>
  )
}

function AddressField({
  ref,
  family,
  value,
  onChange,
}: {
  ref: Ref<TextInputInstance>
  family: AddressFamily
  value: string
  onChange: (value: string) => void
}) {
  const theme = useTheme()
  const { name, looks } = ADDRESS_FAMILY_WORDS[family]
  return (
    <TextInput
      ref={ref}
      multiline
      accessibilityLabel={`Ton adresse ${name}`}
      placeholder={looks}
      placeholderTextColor={theme.muted}
      value={value}
      onChangeText={onChange}
      autoCorrect={false}
      autoCapitalize="none"
      autoComplete="off"
      spellCheck={false}
      maxFontSizeMultiplier={LARGEST_TEXT}
      style={{
        minHeight: 92,
        borderRadius: 16,
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 12,
        textAlignVertical: 'top',
        fontFamily: face(500),
        fontSize: 18,
        color: theme.foreground,
        backgroundColor: theme.control,
      }}
    />
  )
}

/** « Coller »: pale blue, one tap. */
function PasteKey({ onPaste }: { onPaste: (text: string) => void }) {
  const theme = useTheme()
  return (
    <Press
      accessibilityLabel="Coller"
      onPress={() => {
        haptic.key()
        void readClipboard().then(onPaste)
      }}
      style={{
        minHeight: 50,
        gap: 8,
        borderRadius: 25,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: mix(theme.primary, theme.card, 0.1),
      }}
    >
      <ClipboardPaste size={20} color={theme.primary} />
      <T weight={600} color={theme.primary}>
        Coller
      </T>
    </Press>
  )
}

/** What was pasted, in a few words; its room is kept while nothing is. */
function AddressWords({
  words,
}: {
  words: { tone: 'ok' | 'wrong' | 'danger'; text: string } | null
}) {
  const theme = useTheme()
  const ok = words?.tone === 'ok'
  const Icon = ok ? CircleCheck : CircleAlert
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        minHeight: 24,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {words && (
        <>
          <Icon size={18} color={ok ? theme.primary : theme.destructive} />
          <T
            size={16}
            weight={500}
            color={ok ? undefined : theme.destructive}
            accessibilityRole={ok ? undefined : 'alert'}
            style={{ flexShrink: 1 }}
          >
            {words.text}
          </T>
        </>
      )}
    </View>
  )
}
