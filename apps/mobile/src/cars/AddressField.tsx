import { addressLines, PLACE_PACE_MS, PLACE_TEXT_MIN } from '@capi/shared/fuel'
import type { LucideIcon } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import type { PlaceDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { searchPlaces } from './queries'

/** An address on its two lines: the street, then « 75002 Paris ». */
function Lines({ label }: { label: string }) {
  const theme = useTheme()
  const [street, city] = addressLines(label)
  return (
    <View style={{ flex: 1 }}>
      <T size={18}>{street}</T>
      {city && (
        <T size={15.5} color={theme.muted}>
          {city}
        </T>
      )}
    </View>
  )
}

/** The suggestions for what is typed, asked a moment after the last key. */
function usePlaces(text: string, asking: boolean) {
  const [places, setPlaces] = useState<PlaceDto[]>([])
  const [busy, setBusy] = useState(false)
  const query = text.trim()
  useEffect(() => {
    if (!asking || query.length < PLACE_TEXT_MIN) {
      setPlaces([])
      setBusy(false)
      return
    }
    setBusy(true)
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchPlaces(query, controller.signal)
        .then((answer) => answer.places)
        .catch(() => [])
        .then((found) => {
          if (controller.signal.aborted) return
          setPlaces(found)
          setBusy(false)
        })
    }, PLACE_PACE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, asking])
  return { places, busy }
}

/**
 * An address typed with suggestions (#1125): the text goes to IGN through
 * the API, a picked suggestion gives its point and shows in full, on two
 * lines; a tap types it again. Nothing is kept: the address only serves to
 * compute the km.
 */
export function AddressField({
  icon: Icon,
  label,
  value,
  onPick,
}: {
  icon: LucideIcon
  /** « Départ », « Arrivée ». */
  label: string
  value: PlaceDto | null
  onPick: (place: PlaceDto | null) => void
}) {
  const theme = useTheme()
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(false)
  const { places, busy } = usePlaces(text, typing && value === null)
  const line = {
    minHeight: 56,
    gap: 14,
    flexDirection: 'row',
    alignItems: 'center',
  } as const
  if (value)
    return (
      <Press
        sink={0.98}
        accessibilityLabel={`${label} : ${value.label}, changer`}
        onPress={() => {
          haptic.key()
          setText(value.label)
          setTyping(true)
          onPick(null)
        }}
        style={{ ...line, paddingVertical: 6 }}
      >
        <Icon size={22} color={theme.primary} />
        <Lines label={value.label} />
      </Press>
    )
  return (
    <View>
      <View style={line}>
        <Icon size={22} color={theme.primary} />
        <TextInput
          accessibilityLabel={label}
          placeholder={label}
          placeholderTextColor={theme.muted}
          value={text}
          autoFocus={typing}
          autoCorrect={false}
          returnKeyType="search"
          maxLength={200}
          maxFontSizeMultiplier={LARGEST_TEXT}
          onFocus={() => setTyping(true)}
          onChangeText={setText}
          onSubmitEditing={() => {
            const first = places.at(0)
            if (first) onPick(first)
          }}
          style={{
            flex: 1,
            // A browser gives a field a width of its own.
            minWidth: 0,
            minHeight: 56,
            fontSize: 18,
            fontFamily: face(400),
            color: theme.foreground,
          }}
        />
        {busy && <ActivityIndicator color={theme.muted} />}
      </View>
      {places.map((place) => (
        <Press
          key={`${place.label}${place.lon}${place.lat}`}
          sink={0.98}
          accessibilityLabel={place.label}
          onPress={() => {
            haptic.choice()
            setTyping(false)
            onPick(place)
          }}
          style={{
            ...line,
            minHeight: 52,
            paddingLeft: 36,
            paddingVertical: 5,
          }}
        >
          <Lines label={place.label} />
        </Press>
      ))}
    </View>
  )
}
