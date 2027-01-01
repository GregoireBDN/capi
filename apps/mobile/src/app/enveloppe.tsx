import { QUESTIONS } from '@capi/shared/questions'
import { ask } from '#/lib/ask'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  Tags,
  Target,
} from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import {
  draftBody,
  draftChanged,
  draftError,
  editorDraft,
} from '@capi/shared/envelope-editor'
import type { EditorDraft } from '@capi/shared/envelope-editor'
import { colorIcon } from '@capi/shared/flags'
import { formatCalendarDate } from '@capi/shared/money'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { plural } from '@capi/shared/plural'
import { AmountField } from '#/add/AmountField'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { PalettePage, WheelPage } from '#/envelopes/Colors'
import { DuePage, IconPage, PaysPage } from '#/envelopes/EditorPages'
import { FormPages } from '#/envelopes/FormPages'
import { Identity } from '#/envelopes/Identity'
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
import { Card } from '#/ui/Card'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { SettingRow, ValueRow } from '#/ui/SettingRow'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const NAME_MAX = 60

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

type Detail = 'icon' | 'color' | 'due' | 'pays'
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
  const changed = draftChanged(draft, envelope)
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

  const archive = () => {
    haptic.key()
    void act('archive', async () => {
      await updateEnvelope(envelope.id, { archived: !envelope.archived })
      return {
        text: envelope.archived ? 'Enveloppe restaurée' : 'Enveloppe archivée',
      }
    })
  }

  function remove() {
    const run = () =>
      void act('remove', async () => {
        await removeEnvelope(envelope.id)
        return { text: 'Enveloppe supprimée', gone: true }
      })
    ask({
      question: QUESTIONS.envelope(envelope.name),
      look: { icon: categoryIcon(envelope.icon), color: envelope.color },
      run,
    })
  }

  const pages = {
    icon: (
      <IconPage
        flags
        value={draft.icon}
        color={color}
        onBack={back}
        onPick={(icon) => change({ icon })}
      />
    ),
    color: (
      <PalettePage
        value={color}
        onBack={back}
        onPick={(next) => change({ color: next })}
        onFree={() => setStep(2)}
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
      <FormPages
        step={step}
        onStep={setStep}
        form={
          <ScrollView
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={ROOM}
          >
            <Identity
              icon={draft.icon}
              color={color}
              name={draft.name}
              unnamed="Enveloppe"
              placeholder="Vacances"
              maxLength={NAME_MAX}
              onName={(name) => change({ name })}
              onIcon={() => open('icon')}
              onColor={() => open('color')}
            />
            <Settings
              draft={draft}
              itemised={itemised}
              onTarget={(target) => change({ target })}
              onOpen={open}
            />
          </ScrollView>
        }
        detail={detail}
        pages={pages}
        wheel={
          <WheelPage
            value={color}
            icon={colorIcon(draft.icon)}
            onBack={() => setStep(1)}
            onPick={(next) => {
              change({ color: next })
              back()
            }}
          />
        }
      />
      {step === 0 && (
        <SaveDock
          onSave={save}
          onDelete={remove}
          beside={{
            icon: envelope.archived ? ArchiveRestore : Archive,
            label: envelope.archived ? 'Restaurer' : 'Archiver',
            busy: sending === 'archive',
            onPress: archive,
          }}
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
