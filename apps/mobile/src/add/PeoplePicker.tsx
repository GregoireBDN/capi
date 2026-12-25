import { Check, Plus, Search } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { peopleOffered } from '@capi/shared/people'
import { samePerson } from '@capi/shared/shares'
import type { Person } from '@capi/shared/shares'
import type { ContactDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { PersonDisc } from '#/owed/PersonDisc'

/**
 * Choosing people (#359): a search field, then a row per contact, and
 * « Ajouter « Léa » » for a name nobody has yet (created on save). A tap
 * picks; on someone chosen it takes them out, when several can be.
 */
export function PeoplePicker({
  label,
  contacts,
  chosen,
  onPick,
  onRemove,
}: {
  /** « Qui a payé ? », for VoiceOver. */
  label: string
  contacts: readonly ContactDto[]
  chosen: readonly Person[]
  onPick: (person: Person) => void
  /** Several people: a tap on a chosen one. */
  onRemove?: (person: Person) => void
}) {
  const theme = useTheme()
  const [text, setText] = useState('')
  const { typed, people, known } = peopleOffered(contacts, chosen, text)
  const isChosen = (person: Person) =>
    chosen.some((other) => samePerson(other, person))
  const pick = (person: Person) => {
    haptic.choice()
    if (onRemove && isChosen(person)) onRemove(person)
    else onPick(person)
    setText('')
  }
  const adding = typed !== '' && !known
  return (
    <View style={{ gap: 12 }}>
      <TextField
        icon={Search}
        label="Chercher ou ajouter"
        value={text}
        onChange={setText}
        maxLength={60}
        returnKeyType="done"
        onSubmitEditing={() => {
          if (!typed) return
          pick(people.at(0) ?? { contactId: null, name: typed })
        }}
      />
      {(people.length > 0 || adding) && (
        <Card accessibilityLabel={label} style={{ padding: 7, gap: 3 }}>
          {people.map((person) => {
            const picked = isChosen(person)
            return (
              <Press
                key={person.contactId ?? `new:${person.name}`}
                sink={0.98}
                accessibilityRole={onRemove ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: picked }}
                accessibilityLabel={person.name}
                onPress={() => pick(person)}
                style={{
                  minHeight: 54,
                  borderRadius: radii.control,
                  paddingHorizontal: 11,
                  gap: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: picked
                    ? pale(theme.primary, theme.card, theme)
                    : 'transparent',
                }}
              >
                <PersonDisc name={person.name} />
                <View style={{ flex: 1 }}>
                  <T size={18} weight={picked ? 600 : 400} numberOfLines={1}>
                    {person.name}
                  </T>
                  {person.contactId === null && (
                    <T size={15.5} color={theme.muted}>
                      Nouveau contact
                    </T>
                  )}
                </View>
                {picked && (
                  <Check size={22} color={theme.primary} strokeWidth={3} />
                )}
              </Press>
            )
          })}
          {adding && (
            <Press
              sink={0.98}
              onPress={() => pick({ contactId: null, name: typed })}
              style={{
                minHeight: 54,
                paddingHorizontal: 11,
                gap: 14,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Disc icon={Plus} color={theme.primary} />
              <T size={18} numberOfLines={1} style={{ flex: 1 }}>
                Ajouter « {typed} »
              </T>
            </Press>
          )}
        </Card>
      )}
      {people.length === 0 && !typed && (
        <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
          Tape un nom pour ajouter quelqu’un
        </T>
      )}
    </View>
  )
}
