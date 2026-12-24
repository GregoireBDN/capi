import { wordsToSave } from '@capi/shared/people'
import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  Camera,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react-native'
import { useState } from 'react'
import {
  Alert,
  Platform,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native'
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
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { SectionTitle } from '#/ui/SectionTitle'
import { TextRow } from '#/ui/SettingRow'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { toast } from '#/ui/Toast'
import type { Act } from './act'
import { pickContactPhoto } from './contact-photo'
import { FirstPage, Refusal } from './Parts'

/**
 * What the editor does with the photo on « Enregistrer »: `undefined`
 * nothing, `null` takes it off, a `data:` address sets it.
 */
type PhotoDraft = string | null | undefined

const NAME_MAX = 60
const WORD_MAX = 40
const DISC = 112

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
        name={name}
        photo={photo}
        has={Boolean(contact?.photoAt)}
        onChange={setPhoto}
      />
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
 * The big disc that takes a photo: a tap offers the camera or the library
 * (the camera badge while there is none), the ✕ badge takes it off.
 */
function PhotoKey({
  name,
  photo,
  has,
  onChange,
}: {
  name: string
  photo: PhotoDraft
  /** The contact has a photo saved. */
  has: boolean
  onChange: (photo: PhotoDraft) => void
}) {
  const theme = useTheme()
  const shown = photo === undefined ? has : photo !== null
  async function pick(source: 'camera' | 'photos') {
    try {
      const picked = await pickContactPhoto(source)
      if (picked === 'denied')
        return toast({ text: 'Autorise l’appareil photo dans Réglages › Capi' })
      if (picked) onChange(picked)
    } catch {
      haptic.refused()
      toast({ text: 'Cette image ne s’ouvre pas' })
    }
  }
  function ask() {
    haptic.key()
    // A browser only has its file picker: that build is for screenshots.
    if (Platform.OS === 'web') return void pick('photos')
    Alert.alert('Photo', undefined, [
      { text: 'Prendre une photo', onPress: () => void pick('camera') },
      { text: 'Choisir une photo', onPress: () => void pick('photos') },
      { text: 'Annuler', style: 'cancel' },
    ])
  }
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: DISC, height: DISC }}>
        <Press
          accessibilityLabel={shown ? 'Changer la photo' : 'Ajouter une photo'}
          onPress={ask}
        >
          <PersonDisc
            name={name || '?'}
            size={DISC}
            // The draft once touched, else the contact's own, found by name.
            photo={photo === undefined && has ? undefined : (photo ?? null)}
          />
          {!shown && (
            <View
              style={{
                position: 'absolute',
                right: 0,
                bottom: 0,
                width: 34,
                height: 34,
                borderRadius: 17,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.primary,
                borderWidth: 2,
                borderColor: theme.panel,
              }}
            >
              <Camera size={17} color={theme.onPrimary} />
            </View>
          )}
        </Press>
        {shown && (
          <View style={{ position: 'absolute', top: -8, right: -8 }}>
            <RoundKey
              kind="card"
              label="Retirer la photo"
              icon={X}
              onPress={() => {
                haptic.key()
                onChange(null)
              }}
            />
          </View>
        )}
      </View>
    </View>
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
