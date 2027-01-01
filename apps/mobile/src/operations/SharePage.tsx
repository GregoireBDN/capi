import { Plus, Search, X } from 'lucide-react-native'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { Sharing } from '@capi/shared/category-sharing'
import { formatCents } from '@capi/shared/money'
import {
  nameKey,
  partsOf,
  withoutPerson,
  withPerson,
  withTyped,
} from '@capi/shared/shares'
import type { Person, ShareDraft } from '@capi/shared/shares'
import type { ContactDto, TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { PersonDisc } from '#/owed/PersonDisc'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { DetailPage } from './DetailPage'
import { AmountBox, NARROW } from './AmountBox'
import { shareLabel } from './OptionPages'

/** An operation's « Partager » page. */
export function SharePage({
  item,
  sharing: { usual, share },
  onBack,
  ...fields
}: Omit<ShareFieldsProps, 'draft'> & {
  item: TransactionDto
  /** Who shares it now, whoever decided (#1879). */
  sharing: Sharing
  onBack: () => void
}) {
  return (
    <DetailPage title={shareLabel(item, usual !== null)} onBack={onBack}>
      <ShareFields {...fields} draft={share} />
    </DetailPage>
  )
}

interface ShareFieldsProps {
  /** The operation's amount now, without its sign. */
  totalCents: number
  draft: ShareDraft
  contacts: readonly ContactDto[]
  onChange: (draft: ShareDraft) => void
}

/**
 * Who shares it and how (#359): one choice for everyone (« Moitié » with
 * one person, « Parts égales » with several, or « Montants » typed), each
 * person removable, « Ma part » as it goes. Then the contacts to add, or a
 * new name. The same while adding an expense (#1334).
 */
export function ShareFields({
  totalCents,
  draft,
  contacts,
  onChange,
}: ShareFieldsProps) {
  const theme = useTheme()
  const parts = partsOf(draft, totalCents)
  const mine = totalCents - parts.reduce<number>((sum, p) => sum + (p ?? 0), 0)
  const tight = useWindowDimensions().width <= NARROW
  const single = draft.people.length === 1
  return (
    <>
      {draft.people.length > 0 && (
        <>
          <ChoiceTiles
            options={[
              { value: 'even', label: single ? 'Moitié' : 'Parts égales' },
              { value: 'amount', label: 'Montants' },
            ]}
            value={draft.mode === 'amount' ? 'amount' : 'even'}
            onChange={(mode) =>
              onChange(withTyped(draft, totalCents, mode === 'amount'))
            }
          />
          <Card
            style={{ paddingVertical: 6, paddingLeft: 14, paddingRight: 6 }}
          >
            {draft.people.map((person, index) => (
              <View
                key={person.contactId ?? person.name}
                style={{
                  minHeight: 56,
                  gap: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                {!tight && <PersonDisc name={person.name} />}
                <T size={18} numberOfLines={1} style={{ flex: 1 }}>
                  {person.name}
                </T>
                {draft.mode === 'amount' ? (
                  <AmountBox
                    tight={tight}
                    label={`Part de ${person.name}`}
                    value={draft.texts[index] ?? ''}
                    onChange={(text) =>
                      onChange({
                        ...draft,
                        texts: draft.people.map((_, at) =>
                          at === index ? text : (draft.texts[at] ?? ''),
                        ),
                      })
                    }
                  />
                ) : (
                  <T size={18} tabular>
                    {formatCents(parts[index] ?? 0)}
                  </T>
                )}
                <RoundKey
                  label={`Retirer ${person.name}`}
                  icon={X}
                  onPress={() => {
                    haptic.key()
                    onChange(withoutPerson(draft, totalCents, index))
                  }}
                />
              </View>
            ))}
            <View
              accessible
              style={{
                minHeight: 50,
                paddingRight: 12,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <T size={18} weight={600}>
                Ma part
              </T>
              <T
                size={18}
                weight={600}
                tabular
                color={mine <= 0 ? theme.destructive : theme.foreground}
              >
                {formatCents(mine)}
              </T>
            </View>
          </Card>
        </>
      )}
      <People
        chosen={draft.people}
        contacts={contacts}
        onAdd={(person) => {
          haptic.choice()
          onChange(withPerson(draft, totalCents, person))
        }}
      />
    </>
  )
}

/** The contacts not chosen yet, searched, and a new name to add. */
function People({
  chosen,
  contacts,
  onAdd,
}: {
  chosen: readonly Person[]
  contacts: readonly ContactDto[]
  onAdd: (person: Person) => void
}) {
  const [text, setText] = useState('')
  const typed = nameKey(text)
  const taken = new Set(chosen.map(({ name }) => nameKey(name)))
  const offered = contacts.filter(
    ({ name, archivedAt }) =>
      !archivedAt && !taken.has(nameKey(name)) && nameKey(name).includes(typed),
  )
  const known =
    taken.has(typed) || contacts.some(({ name }) => nameKey(name) === typed)
  const add = (person: Person) => {
    setText('')
    onAdd(person)
  }
  return (
    <>
      <TextField
        icon={Search}
        label={chosen.length > 0 ? 'Ajouter quelqu’un' : 'Avec qui ?'}
        value={text}
        maxLength={80}
        autoCorrect={false}
        onChange={setText}
      />
      {(offered.length > 0 || (typed !== '' && !known)) && (
        <Card style={{ padding: 7 }}>
          {offered.map(({ id, name }) => (
            <PersonRow
              key={id}
              label={name}
              onPress={() => add({ contactId: id, name })}
            />
          ))}
          {typed !== '' && !known && (
            <PersonRow
              added
              label={`Ajouter « ${text.trim()} »`}
              onPress={() => add({ contactId: null, name: text.trim() })}
            />
          )}
        </Card>
      )}
    </>
  )
}

function PersonRow({
  added = false,
  label,
  onPress,
}: {
  /** A new name, « Ajouter « Léa » », not a contact yet. */
  added?: boolean
  label: string
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      onPress={onPress}
      style={{
        minHeight: 54,
        borderRadius: radii.control,
        paddingHorizontal: 11,
        gap: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {added ? (
        <Disc icon={Plus} color={theme.primary} />
      ) : (
        <PersonDisc name={label} />
      )}
      <T size={18} numberOfLines={1} style={{ flex: 1 }}>
        {label}
      </T>
    </Press>
  )
}
