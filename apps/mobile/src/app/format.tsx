import {
  profileErrorMessage,
  uploadErrorMessage,
} from '@capi/shared/import-errors'
import {
  formatBody,
  formatInvalid,
  startFormat,
} from '@capi/shared/import-format'
import type { FormatDraft } from '@capi/shared/import-format'
import { Redirect, router } from 'expo-router'
import { useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { ROOM } from '#/operations/DetailPage'
import { formatAsked } from '#/statements/ask-format'
import { FormatCards, FormatSettingPage } from '#/statements/FormatPages'
import type { FormatSetting } from '#/statements/FormatPages'
import { previewFile, refusal, saveFormat } from '#/statements/queries'
import { SaveDock } from '#/ui/KeyboardDock'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * The format of a CSV no reader knows (#431, #1504), a half panel opened
 * from Relevés (`askFormat`): its name, which column is which, how its
 * dates and amounts are written. Saved, it reads the file at once and the
 * next ones of that bank; a file read with a saved format changes it here
 * (#433). A choice is a page of the same panel. Nothing is imported before
 * the preview's « Valider ».
 */
export default function FormatPanel() {
  const theme = useTheme()
  const [asked] = useState(formatAsked)
  const [draft, setDraft] = useState<FormatDraft | null>(
    () =>
      asked &&
      startFormat(asked.inspection, {
        saved: asked.profile,
        defaultName: asked.defaultName,
      }),
  )
  const [setting, setSetting] = useState<FormatSetting>('date')
  const [step, setStep] = useState(0)
  const [changed, setChanged] = useState(false)
  const [busy, setBusy] = useState(false)
  /** « Enregistrer » pressed on a format that lacks something. */
  const [tried, setTried] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Saved but not read yet: a failed read is tried again with it. */
  const saved = useRef<string | null>(null)
  const letGo = useUnsaved(changed && !busy)
  // Nobody asked: a link opened it.
  if (!asked || !draft) return <Redirect href="/connexion" />
  const { file, accountId, inspection, profile } = asked
  const invalid = formatInvalid(draft)
  const said = error ?? (tried ? invalid : null)
  const change = (patch: Partial<FormatDraft>) => {
    setDraft({ ...draft, ...patch })
    setChanged(true)
    setError(null)
    // What is saved no longer says what is typed.
    saved.current = null
  }

  async function save() {
    if (busy || !draft) return
    if (invalid) {
      haptic.refused()
      return setTried(true)
    }
    setBusy(true)
    setError(null)
    try {
      if (saved.current === null) {
        const stored = await saveFormat(
          formatBody(draft, inspection),
          profile?.id,
        ).catch((failure: unknown) => {
          throw new Error(profileErrorMessage(refusal(failure)))
        })
        saved.current = stored.id
      }
      const detail = await previewFile(file, accountId, {
        profileId: saved.current,
      }).catch((failure: unknown) => {
        throw new Error(uploadErrorMessage(refusal(failure)))
      })
      haptic.done()
      letGo()
      router.back()
      asked!.onPreview(detail)
    } catch (failure) {
      haptic.refused()
      setError((failure as Error).message)
      setBusy(false)
    }
  }

  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked={step === 0}>
        {[
          <ScrollView
            key="format"
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={ROOM}
          >
            <View style={{ gap: 4 }}>
              <T size={22} weight={600} accessibilityRole="header">
                {profile ? 'Changer le format' : 'Nouveau format'}
              </T>
              <T size={16.5} color={theme.muted} numberOfLines={1}>
                {file.name}
              </T>
            </View>
            <FormatCards
              draft={draft}
              onChange={change}
              onOpen={(next) => {
                setSetting(next)
                setStep(1)
              }}
            />
          </ScrollView>,
          // Only while it shows: a page out of sight pulls the pager.
          step === 0 ? (
            <View key="none" />
          ) : (
            <FormatSettingPage
              key={setting}
              setting={setting}
              draft={draft}
              inspection={inspection}
              onChange={change}
              onBack={() => setStep(0)}
            />
          ),
        ]}
      </PanelPages>
      {step === 0 && (
        <SaveDock
          label="Enregistrer et lire"
          onSave={() => void save()}
          busy={busy}
          disabled={busy}
          above={
            said && (
              <T
                size={15}
                weight={500}
                color={theme.destructive}
                accessibilityRole="alert"
                style={{ textAlign: 'center' }}
              >
                {said}
              </T>
            )
          }
        />
      )}
    </Sheet>
  )
}
