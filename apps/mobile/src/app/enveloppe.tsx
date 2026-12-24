import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  Pencil,
  Tags,
  Target,
} from 'lucide-react-native'
import { useState } from 'react'
import { Alert, Platform, ScrollView, TextInput, View } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import { formatCalendarDate } from '@capi/shared/money'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { plural } from '@capi/shared/plural'
import { AmountField } from '#/add/AmountField'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { draftBody, draftError, editorDraft } from '#/envelopes/editor-draft'
import type { EditorDraft } from '#/envelopes/editor-draft'
import { DuePage, IconPage, PaysPage, Swatches } from '#/envelopes/EditorPages'
import {
  envelopeQuery,
  removeEnvelope,
  updateEnvelope,
} from '#/envelopes/queries'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { categoriesQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { ROOM } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Press } from '#/ui/Press'
import { SettingRow, ValueRow } from '#/ui/SettingRow'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const NAME_MAX = 60
const BADGE = 64

/**
 * « Modifier » on an envelope's page (#429), a half panel: its name, icon
 * and colour, what it aims at and for when, the categories it pays for,
 * saved at once; archive or delete it (its money goes back to « libre »).
 */
export default function EnvelopeEditor() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const detail = useQuery(envelopeQuery(id))
  return (
    <Sheet>
      {detail.data ? (
        <Editor key={detail.data.id} envelope={detail.data} />
      ) : (
        detail.isError && (
          <LoadError
            error={detail.error}
            busy={detail.isFetching}
            onRetry={() => void detail.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

type Detail = 'icon' | 'due' | 'pays'
type Sending = 'save' | 'archive' | 'remove' | null

function Editor({ envelope }: { envelope: EnvelopeDetailDto }) {
  const theme = useTheme()
  const [draft, setDraft] = useState(() => editorDraft(envelope))
  const [detail, setDetail] = useState<Detail>('icon')
  const [step, setStep] = useState(0)
  const [sending, setSending] = useState<Sending>(null)
  const [error, setError] = useState<string | null>(null)
  const categories = useQuery(categoriesQuery).data ?? []
  const itemised = envelope.estimate !== null
  const busy = sending !== null
  const changed =
    JSON.stringify(draft) !== JSON.stringify(editorDraft(envelope))
  const letGo = useUnsaved(changed && !busy)
  const color = draft.color ?? DEFAULT_CATEGORY_COLOR
  const change = (patch: Partial<EditorDraft>) =>
    setDraft((current) => ({ ...current, ...patch }))
  const open = (page: Detail) => {
    setDetail(page)
    setStep(1)
  }
  const back = () => setStep(0)

  /** One request, then the panel closes on what it did. */
  async function act(
    kind: Exclude<Sending, null>,
    run: () => Promise<{ text: string; gone?: boolean }>,
  ) {
    if (busy) return
    setSending(kind)
    setError(null)
    try {
      const { text, gone } = await run()
      haptic.done()
      letGo()
      // Its page is gone with it: back to the list.
      if (gone) router.dismissTo('/reserves')
      else router.back()
      toast({ text })
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setSending(null)
    }
  }

  function save() {
    const refused = draftError(draft, itemised)
    if (refused) {
      haptic.refused()
      return setError(refused)
    }
    void act('save', async () => {
      await updateEnvelope(envelope.id, draftBody(draft, itemised))
      return { text: 'Enveloppe enregistrée' }
    })
  }

  const archive = () =>
    void act('archive', async () => {
      await updateEnvelope(envelope.id, { archived: !envelope.archived })
      return {
        text: envelope.archived ? 'Enveloppe restaurée' : 'Enveloppe archivée',
      }
    })

  function remove() {
    const run = () =>
      void act('remove', async () => {
        await removeEnvelope(envelope.id)
        return { text: 'Enveloppe supprimée', gone: true }
      })
    // A browser has no such question: that build is for screenshots only.
    if (Platform.OS === 'web') return run()
    haptic.key()
    Alert.alert(
      `Supprimer ${envelope.name} ?`,
      'Son argent redevient « libre ». Les dépenses qu’elle a payées restent dans leur mois.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: run },
      ],
    )
  }

  const pages = {
    icon: (
      <IconPage
        value={draft.icon}
        color={color}
        onBack={back}
        onPick={(icon) => change({ icon })}
      />
    ),
    due: (
      <DuePage
        value={draft.dueDate}
        today={currentDay()}
        onBack={back}
        onChange={(dueDate) => change({ dueDate })}
      />
    ),
    pays: (
      <PaysPage
        categories={categories}
        value={draft.categoryIds}
        onBack={back}
        onChange={(categoryIds) => change({ categoryIds })}
      />
    ),
  }

  return (
    <>
      <PanelPages step={step} onStep={setStep} locked={step === 0}>
        {[
          <ScrollView
            key="form"
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={ROOM}
          >
            <Identity
              draft={draft}
              color={color}
              onName={(name) => change({ name })}
              onIcon={() => open('icon')}
            />
            <Swatches
              value={draft.color}
              onChange={(next) => change({ color: next })}
            />
            <Settings
              draft={draft}
              itemised={itemised}
              onTarget={(target) => change({ target })}
              onOpen={open}
            />
            <Button
              kind="quiet"
              icon={envelope.archived ? ArchiveRestore : Archive}
              label={envelope.archived ? 'Restaurer' : 'Archiver'}
              busy={sending === 'archive'}
              disabled={busy}
              onPress={() => {
                haptic.key()
                archive()
              }}
            />
          </ScrollView>,
          // Only while it shows: a field in a page out of sight pulls the pager.
          step === 1 ? pages[detail] : <View key="none" />,
        ]}
      </PanelPages>
      {step === 0 && (
        <SaveDock
          onSave={save}
          onDelete={remove}
          busy={sending === 'save'}
          disabled={busy || !changed}
          above={
            error && (
              <T
                size={15}
                color={theme.destructive}
                style={{ textAlign: 'center' }}
              >
                {error}
              </T>
            )
          }
        />
      )}
    </>
  )
}

/** The big badge with its pencil (#1260), the name typed beside it. */
function Identity({
  draft,
  color,
  onName,
  onIcon,
}: {
  draft: EditorDraft
  color: string
  onName: (name: string) => void
  onIcon: () => void
}) {
  const theme = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Press
        sink={0.94}
        accessibilityLabel="Changer l’icône"
        onPress={() => {
          haptic.open()
          onIcon()
        }}
        style={{ width: BADGE, height: BADGE }}
      >
        <Disc
          icon={categoryIcon(draft.icon)}
          color={color}
          size={BADGE}
          solid
        />
        <View
          style={{
            position: 'absolute',
            right: -4,
            bottom: -4,
            width: 28,
            height: 28,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.card,
          }}
        >
          <Pencil size={14} color={theme.foreground} />
        </View>
      </Press>
      <TextInput
        accessibilityLabel="Nom"
        placeholder="Nom"
        placeholderTextColor={theme.muted}
        value={draft.name}
        maxLength={NAME_MAX}
        maxFontSizeMultiplier={LARGEST_TEXT}
        returnKeyType="done"
        onChangeText={onName}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 56,
          fontSize: 24,
          fontFamily: face(600),
          color: theme.foreground,
        }}
      />
    </View>
  )
}

/** What it aims at, for when, and what it pays for. */
function Settings({
  draft,
  itemised,
  onTarget,
  onOpen,
}: {
  draft: EditorDraft
  /** With an estimate the target is its lines: not typed here. */
  itemised: boolean
  onTarget: (target: string) => void
  onOpen: (page: Detail) => void
}) {
  const theme = useTheme()
  const paid = draft.categoryIds.length
  return (
    <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
      {!itemised && (
        <SettingRow icon={Target} color={theme.primary}>
          <T size={18} style={{ flex: 1 }}>
            Montant visé
          </T>
          <AmountField
            label="Montant visé"
            value={draft.target}
            onChange={onTarget}
            size={18}
            color={theme.muted}
          />
          <T size={18} color={theme.muted}>
            €
          </T>
        </SettingRow>
      )}
      <ValueRow
        icon={CalendarDays}
        color={theme.primary}
        label="Pour le"
        value={
          draft.dueDate ? formatCalendarDate(draft.dueDate) : 'Sans échéance'
        }
        onPress={() => onOpen('due')}
      />
      <ValueRow
        icon={Tags}
        color={theme.primary}
        label="Paie pour"
        value={paid === 0 ? 'Rien' : plural(paid, 'catégorie', 'catégories')}
        onPress={() => onOpen('pays')}
      />
    </Card>
  )
}
