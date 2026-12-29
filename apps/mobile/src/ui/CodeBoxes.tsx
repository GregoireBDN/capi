import { useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { TextInput } from './covered'
import { T } from './T'

const LENGTH = 6
const PLACES = Array.from({ length: LENGTH }, (_, place) => place)

/**
 * Six digits in six boxes, sent by themselves once typed; a wrong code
 * (`onComplete` answers false) empties them. The real field lies over the
 * boxes: the iPhone offers the code received above its keyboard.
 */
export function CodeBoxes({
  label,
  onComplete,
}: {
  label: string
  onComplete: (code: string) => Promise<boolean>
}) {
  const theme = useTheme()
  const [code, setCode] = useState('')
  const [checking, setChecking] = useState(false)

  const type = (text: string) => {
    if (checking) return
    const digits = text.replace(/\D/g, '').slice(0, LENGTH)
    setCode(digits)
    if (digits.length < LENGTH) return
    setChecking(true)
    void onComplete(digits).then((right) => {
      setChecking(false)
      if (!right) setCode('')
    })
  }
  return (
    <View style={{ opacity: checking ? 0.5 : 1 }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ flexDirection: 'row', gap: 7 }}
      >
        {PLACES.map((place) => (
          <View
            key={place}
            style={{
              flex: 1,
              height: 60,
              borderRadius: radii.md,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.control,
              borderWidth: 2,
              borderColor:
                place === code.length ? theme.primary : theme.control,
            }}
          >
            <T size={26} weight={600} tabular allowFontScaling={false}>
              {code.charAt(place)}
            </T>
          </View>
        ))}
      </View>
      <TextInput
        accessibilityLabel={label}
        value={code}
        onChangeText={type}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus
        caretHidden
        style={{
          position: 'absolute',
          inset: 0,
          // Fully clear, iOS would not take a touch on it.
          opacity: 0.02,
          color: 'transparent',
        }}
      />
    </View>
  )
}
