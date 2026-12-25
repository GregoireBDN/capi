import { parseAmountToCents } from '@capi/shared/amounts'
import { PiggyBank } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'

const LABEL = 'Investi à cette date (facultatif)'

/** What the field holds: nothing, an amount in cents, or something wrong. */
export function investedOf(text: string): {
  cents: number | null
  wrong: boolean
} {
  if (text.trim() === '') return { cents: null, wrong: false }
  const cents = parseAmountToCents(text)
  return { cents, wrong: cents === null }
}

/**
 * « Investi à cette date » of an investment's value (#360), under « Plus
 * d’options »: open by itself on a value that has one. Give it a `key` that
 * changes when the form starts again.
 */
export function InvestedField({
  text,
  onChange,
}: {
  text: string
  onChange: (text: string) => void
}) {
  const theme = useTheme()
  const [more, setMore] = useState(text !== '')
  if (!more)
    return <TextLink label="Plus d’options" onPress={() => setMore(true)} />
  return (
    <View style={{ gap: 6 }}>
      <T
        size={16}
        weight={500}
        color={theme.muted}
        style={{ paddingHorizontal: 6 }}
      >
        {LABEL}
      </T>
      <TextField
        icon={PiggyBank}
        label="ex. 13 800"
        accessibilityLabel={LABEL}
        value={text}
        keyboardType="decimal-pad"
        error={
          investedOf(text).wrong ? 'Montant invalide (ex. 13 800)' : undefined
        }
        hint="Pour un relevé qui l’indique : versements moins retraits."
        onChange={onChange}
      />
    </View>
  )
}
