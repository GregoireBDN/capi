import { parseAmountToCents } from '@capi/shared/amounts'
import { NotebookPen, PiggyBank } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { Named } from '#/ui/PanelParts'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'
import type { ValueDraft } from './value-draft'

const NOTE_MAX = 500
const LABEL = 'Investi à cette date'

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
 * « Plus d’options » of a value: the invested amount some statements print
 * (#360) and a note, out of the way of the value. Give it a `key` that
 * changes when the form starts again.
 */
export function ValueExtras({
  draft,
  set,
  withInvested,
  open,
}: {
  draft: Pick<ValueDraft, 'invested' | 'note'>
  set: (change: Partial<ValueDraft>) => void
  /** An investment's value only. */
  withInvested: boolean
  /** Open by itself, on a value that has one of them. */
  open: boolean
}) {
  const [more, setMore] = useState(open)
  if (!more)
    return <TextLink label="Plus d’options" onPress={() => setMore(true)} />
  return (
    <View style={{ gap: 16 }}>
      {withInvested && (
        <Named name={LABEL}>
          <TextField
            icon={PiggyBank}
            label="ex. 13 800"
            accessibilityLabel={LABEL}
            value={draft.invested}
            keyboardType="decimal-pad"
            error={
              investedOf(draft.invested).wrong
                ? 'Montant invalide (ex. 13 800)'
                : undefined
            }
            hint="Pour un relevé qui l’indique : versements moins retraits."
            onChange={(invested) => set({ invested })}
          />
        </Named>
      )}
      <TextField
        icon={NotebookPen}
        label="Note"
        value={draft.note}
        maxLength={NOTE_MAX}
        onChange={(note) => set({ note })}
      />
    </View>
  )
}
