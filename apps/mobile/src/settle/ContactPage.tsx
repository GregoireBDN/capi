import { wordsToSave } from '@capi/shared/people'
import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, useWindowDimensions, View } from 'react-native'
import type { ContactDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { NARROW } from '#/operations/AmountBox'
import { PersonDisc } from '#/owed/PersonDisc'
import {
  createContact,
  removeContact,
  removeContactPhoto,
  setContactPhoto,
  updateContact,
} from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { PHOTO_DISC, PhotoKey } from '#/ui/PhotoKey'
import { RoundKey } from '#/ui/RoundKey'
import { SectionTitle } from '#/ui/SectionTitle'
import { TextRow } from '#/ui/SettingRow'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import type { Act } from './act'
import { FirstPage, Refusal } from './Parts'

/**
 * What the editor does with the photo on « Enregistrer »: `undefined`
 * nothing, `null` takes it off, a `data:` address sets it.
 */
type PhotoDraft = string | null | undefined

const NAME_MAX = 60
const WORD_MAX = 40

/**
 * A contact's editor (#1245, the owner's « 1 · Liste »): the photo over the
 * name, then one row per word of their bank labels and a row to add one;
 * « Enregistrer » at the bottom, archive and delete under it. No
 * explanatory sentence.
 */
export function ContactPage({
  contact,
  act,
}: {
  contact: ContactDto | null
  act: Act
}) {
  const [name, setName] = useState(contact?.name ?? '')
  const [words, setWords] = useState<string[]>(contact?.matchLabels ?? [])
  const [pending, setPending] = useState('')
  const [photo, setPhoto] = useState<PhotoDraft>(undefined)
  const theme = useTheme()
  const ok = name.trim() !== ''

  async function save() {
    const body = {
      name: name.trim(),
      matchLabels: wordsToSave(words, pending),
      // No usual day any more (the owner, 2026-12-22): saving clears an old one.
      repaymentDay: null,
    }
    const saved = contact
      ? await updateContact(contact.id, body)
      : await createContact(body)
    if (typeof photo === 'string') await setContactPhoto(saved.id, photo)
    else if (photo === null && contact?.photoAt)
      await removeContactPhoto(saved.id)
  }

  return (
    <FirstPage title={name.trim() || 'Nouveau contact'}>
      <PhotoKey
        shown={photo === undefined ? Boolean(contact?.photoAt) : photo !== null}
        onChange={setPhoto}
      >
        <PersonDisc
          name={name || '?'}
          size={PHOTO_DISC}
          // The draft once touched, else the contact's own, found by name.
          photo={
            photo === undefined && contact?.photoAt
              ? undefined
              : (photo ?? null)
          }
        />
      </PhotoKey>
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <TextRow
          icon={User}
          color={theme.primary}
          label="Nom"
          value={name}
          maxLength={NAME_MAX}
          onChange={setName}
        />
      </Card>
      <View style={{ gap: 6 }}>
        <SectionTitle>Virements</SectionTitle>
        <Words
          words={words}
          pending={pending}
          onChange={setWords}
          onPending={setPending}
        />
      </View>
      <Refusal error={act.error} />
      <Button
        label={contact ? 'Enregistrer' : 'Ajouter'}
        busy={act.busy}
        disabled={!ok}
        onPress={() =>
          void act.act(save, () => ({
            text: contact ? 'Contact modifié' : 'Contact ajouté',
          }))
        }
      />
      {contact && <Keys contact={contact} act={act} />}
    </FirstPage>
  )
}

/**
 * The words of their bank labels: a line each with its ✕, then the line
 * that adds one. They suggest which transfers are their repayments.
 */
function Words({
  words,
  pending,
  onChange,
  onPending,
}: {
  words: readonly string[]
  /** What is typed and not yet a word: saved too. */
  pending: string
  onChange: (words: string[]) => void
  onPending: (text: string) => void
}) {
  const theme = useTheme()
  const add = () => {
    onChange(wordsToSave(words, pending))
    onPending('')
  }
  return (
    <Card style={{ paddingVertical: 4, paddingLeft: 14, paddingRight: 6 }}>
      {words.map((word) => (
        <View
          key={word}
          style={{
            minHeight: 52,
            gap: 12,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <ArrowDownLeft size={20} color={theme.good} />
          <T size={18} weight={500} numberOfLines={1} style={{ flex: 1 }}>
            {word}
          </T>
          <RoundKey
            label={`Retirer ${word}`}
            icon={X}
            onPress={() => {
              haptic.key()
              onChange(words.filter((own) => own !== word))
            }}
          />
        </View>
      ))}
      <View
        style={{
          minHeight: 52,
          gap: 12,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Plus size={20} color={theme.primary} />
        <TextInput
          accessibilityLabel="Ajouter un mot de ses virements"
          placeholder="Ajouter un mot"
          placeholderTextColor={theme.muted}
          value={pending}
          maxLength={WORD_MAX}
          maxFontSizeMultiplier={LARGEST_TEXT}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="done"
          submitBehavior="submit"
          onChangeText={onPending}
          onSubmitEditing={add}
          onBlur={add}
          style={{
            flex: 1,
            // A browser gives a field a width of its own.
            minWidth: 0,
            minHeight: 52,
            fontSize: 18,
            fontFamily: face(500),
            color: theme.foreground,
          }}
        />
      </View>
    </Card>
  )
}

/**
 * Archive (or bring back) and delete, under the main key. A contact with a
 * history cannot be deleted: the API says so, in the panel.
 */
function Keys({ contact, act }: { contact: ContactDto; act: Act }) {
  const archived = contact.archivedAt !== null
  // On a small phone the two keys sit one under the other.
  const row = useWindowDimensions().width > NARROW
  const side = row ? { flex: 1 } : undefined
  const remove = () =>
    void act.act(
      () => removeContact(contact.id),
      () => ({ text: 'Contact supprimé' }),
    )
  return (
    <View style={{ gap: 10, flexDirection: row ? 'row' : 'column' }}>
      <View style={side}>
        <Button
          kind="quiet"
          icon={archived ? ArchiveRestore : Archive}
          label={archived ? 'Rétablir' : 'Archiver'}
          disabled={act.busy}
          onPress={() => {
            haptic.key()
            void act.act(
              () => updateContact(contact.id, { archived: !archived }),
              () => ({
                text: archived ? 'Contact rétabli' : 'Contact archivé',
              }),
            )
          }}
        />
      </View>
      <View style={side}>
        <Button
          kind="danger"
          icon={Trash2}
          label="Supprimer"
          disabled={act.busy}
          onPress={() => {
            haptic.key()
            // A browser has no such question: that build is for screenshots only.
            if (Platform.OS === 'web') return remove()
            Alert.alert(`Supprimer ${contact.name} ?`, undefined, [
              { text: 'Garder', style: 'cancel' },
              { text: 'Supprimer', style: 'destructive', onPress: remove },
            ])
          }}
        />
      </View>
    </View>
  )
}
