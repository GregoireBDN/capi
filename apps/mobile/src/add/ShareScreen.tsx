import { X } from 'lucide-react-native'
import { TextInput, View } from 'react-native'
import { typedAmount } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import { samePerson } from '@capi/shared/people'
import { partsOf, shareAs, shareWith, shareWithout } from '@capi/shared/shares'
import type { ShareDraft } from '@capi/shared/shares'
import type { ContactDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { RoundKey } from '#/ui/RoundKey'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { PeoplePicker } from './PeoplePicker'
import { PersonDisc } from './PersonDisc'

/** One person's part: counted, or typed in « Montants ». */
function Part({
  name,
  cents,
  text,
  onType,
  onRemove,
}: {
  name: string
  cents: number | null
  /** Typed in « Montants »; undefined when the parts are even. */
  text: string | undefined
  onType: (text: string) => void
  onRemove: () => void
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 56,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <PersonDisc name={name} />
      <T size={18} numberOfLines={1} style={{ flex: 1 }}>
        {name}
      </T>
      {text === undefined ? (
        <T size={18} weight={600} tabular>
          {formatCents(cents ?? 0)}
        </T>
      ) : (
        <TextInput
          accessibilityLabel={`Part de ${name}`}
          value={text}
          placeholder="0"
          placeholderTextColor={theme.muted}
          keyboardType="decimal-pad"
          maxFontSizeMultiplier={LARGEST_TEXT}
          selectTextOnFocus
          onChangeText={(typed) => {
            const next = typedAmount(typed)
            if (next !== null) onType(next)
          }}
          style={{
            width: 96,
            minHeight: 44,
            borderRadius: radii.control,
            paddingHorizontal: 12,
            textAlign: 'right',
            fontSize: 18,
            fontFamily: face(600),
            color: theme.foreground,
            backgroundColor: theme.control,
          }}
        />
      )}
      <RoundKey label={`Retirer ${name}`} icon={X} onPress={onRemove} />
    </View>
  )
}

/**
 * Who shares an expense and how (#359): the people, one choice for everyone
 * (« Moitié » with one person, « Parts égales » with several, or « Montants »
 * typed for each), and « Ma part » as it stands.
 */
export function ShareScreen({
  totalCents,
  draft,
  contacts,
  onChange,
}: {
  totalCents: number
  draft: ShareDraft
  contacts: readonly ContactDto[]
  onChange: (draft: ShareDraft) => void
}) {
  const theme = useTheme()
  const parts = partsOf(draft, totalCents)
  const mine =
    totalCents - parts.reduce<number>((sum, part) => sum + (part ?? 0), 0)
  const over = mine < 0
  const typed = draft.mode === 'amount'
  const remove = (index: number) => {
    haptic.key()
    onChange(shareWithout(draft, index, totalCents))
  }
  return (
    <>
      <PeoplePicker
        label="Avec qui ?"
        contacts={contacts}
        chosen={draft.people}
        onPick={(person) => onChange(shareWith(draft, person, totalCents))}
        onRemove={(person) =>
          onChange(
            shareWithout(
              draft,
              draft.people.findIndex((other) => samePerson(other, person)),
              totalCents,
            ),
          )
        }
      />
      {draft.people.length > 0 && (
        <>
          <ChoiceTiles
            value={typed ? 'amount' : 'even'}
            onChange={(how) => onChange(shareAs(draft, how, totalCents))}
            options={[
              {
                value: 'even',
                label: draft.people.length === 1 ? 'Moitié' : 'Parts égales',
              },
              { value: 'amount', label: 'Montants' },
            ]}
          />
          <Card
            style={{ paddingVertical: 4, paddingLeft: 14, paddingRight: 4 }}
          >
            {draft.people.map((person, index) => (
              <Part
                key={person.contactId ?? person.name}
                name={person.name}
                cents={parts[index]}
                text={typed ? (draft.texts[index] ?? '') : undefined}
                onType={(text) =>
                  onChange({
                    ...draft,
                    texts: draft.people.map((_, i) =>
                      i === index ? text : (draft.texts[i] ?? ''),
                    ),
                  })
                }
                onRemove={() => remove(index)}
              />
            ))}
          </Card>
        </>
      )}
      <View
        accessibilityLiveRegion="polite"
        style={{
          minHeight: 56,
          borderRadius: radii.control,
          paddingHorizontal: 16,
          gap: 12,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: over
            ? mix(theme.destructive, theme.background, 0.12)
            : theme.card,
        }}
      >
        <T weight={600} numberOfLines={1} style={{ flex: 1, minWidth: 70 }}>
          Ma part
        </T>
        <T
          weight={600}
          tabular
          numberOfLines={1}
          color={over ? theme.destructive : undefined}
          style={{ flexShrink: 1 }}
        >
          {over
            ? `${formatCents(-mine)} de trop`
            : `${formatCents(mine)} sur ${formatCents(totalCents)}`}
        </T>
      </View>
    </>
  )
}
