import { captureUrl, KEY_DURATIONS, uniqueName } from '@capi/shared/accesses'
import { captureGuide, SHORTCUT_FILES } from '@capi/shared/capture-setup'
import type { AccessScope } from '@capi/shared/accesses'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import {
  Check,
  Clock,
  Download,
  KeyRound,
  Share2,
  Shield,
} from 'lucide-react-native'
import { useState } from 'react'
import { Shown } from '#/assistants/Bits'
import { accessKeysQuery, createAccessKey } from '#/assistants/queries'
import { ScopeTable } from '#/assistants/ScopeTable'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { useFresh } from '#/auth/use-fresh'
import { PanelPage } from '#/ui/PanelPage'
import { ORIGIN } from '#/lib/api-client'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { openWeb } from '#/nav/open-web'
import { shareText } from '#/lib/share-text'
import { Progress } from '#/settings/Steps'
import type { StepMark } from '#/settings/Steps'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

type Step = 'scope' | 'duration' | 'key'

const STEPS: readonly StepMark<Step>[] = [
  { key: 'scope', label: 'Accès', icon: Shield },
  { key: 'duration', label: 'Durée', icon: Clock },
  { key: 'key', label: 'Clé', icon: KeyRound },
]
/**
 * Opened from a way's steps (#1781): back to them, on the step after
 * « Installer ». From anywhere else, back to where one was.
 */
const leave = (way: string | undefined) => {
  if (captureGuide(way)) router.replace(`/raccourci?pour=${way}&etape=2`)
  else router.back()
}

/** A page's title: the shortcut's code is never « clé » (#1781). */
const titleOf = (step: Step, phone: boolean) =>
  phone && step === 'key' ? 'Ton code' : TITLES[step]

/** The shortcut's code (#1781): never « clé » on screen. */
const PHONE_STEPS: readonly StepMark<Step>[] = [
  STEPS[1],
  { key: 'key', label: 'Code', icon: KeyRound },
]
const TITLES: Record<Step, string> = {
  scope: 'Que peut faire ce script ?',
  duration: 'Pour combien de temps ?',
  key: 'Ta clé',
}

/** The key, shown once, and for the capture key where the shortcut sends. */
function Made({
  token,
  phone,
  onDone,
}: {
  token: string
  phone: boolean
  onDone: () => void
}) {
  const theme = useTheme()
  const address = captureUrl(ORIGIN)
  return (
    <>
      <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
        {phone
          ? 'Il ne sera plus jamais affiché.'
          : 'Elle ne sera plus jamais affichée.'}
      </T>
      <Shown label={phone ? 'Code' : 'Clé d’accès'}>{token}</Shown>
      {phone && <Shown label="Lien">{address}</Shown>}
      <Button
        kind="quiet"
        icon={Share2}
        label="Garder ailleurs"
        onPress={() => {
          haptic.open()
          void shareText(phone ? `${token}\n${address}\n` : token)
        }}
      />
      {phone && (
        <>
          {/* Signed for any iPhone (#1018); both ask the code and the link. */}
          <Button
            kind="quiet"
            icon={Download}
            label={'Installer le raccourci «\u00a0Capi\u00a0»'}
            onPress={() => openWeb(SHORTCUT_FILES.capi)}
          />
          {/* The share sheet's, for a screenshot or a receipt (#1020). */}
          <Button
            kind="quiet"
            icon={Download}
            label={'Installer «\u00a0Capi · capture\u00a0»'}
            onPress={() => openWeb(SHORTCUT_FILES.image)}
          />
        </>
      )}
      <Button icon={Check} label="Terminé" onPress={onDone} />
    </>
  )
}

/** How long the key lasts: a tap makes it. */
function Durations({
  busy,
  onChoose,
}: {
  busy: boolean
  onChoose: (days: number | null) => void
}) {
  return (
    <Card style={{ padding: 6, opacity: busy ? 0.5 : 1 }}>
      <ChoiceRows
        options={KEY_DURATIONS.map(({ label }) => ({ value: label, label }))}
        value={null}
        onChange={(label) => {
          if (busy) return
          onChoose(
            KEY_DURATIONS.find((one) => one.label === label)?.days ?? null,
          )
        }}
      />
    </Card>
  )
}

/**
 * « Nouvelle clé » (`?pour=script`) or « Clé de capture » (`?pour=phone`,
 * #1017: it only notes payments « à confirmer », so no first step), a half
 * panel, one decision a page (#329): what it may do, for how long, then the
 * key, shown once and held only in this panel's state. The API wants a
 * sign-in of the last five minutes, asked when older.
 */
export default function NewKeyPanel() {
  const { pour, puis } = useLocalSearchParams<{
    pour?: string
    puis?: string
  }>()
  const phone = pour === 'phone'
  const taken = useQuery(accessKeysQuery).data ?? []
  const [step, setStep] = useState<Step>(phone ? 'duration' : 'scope')
  const [scope, setScope] = useState<AccessScope>(phone ? 'capture' : 'read')
  const [token, setToken] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  // Shown once: leaving loses it.
  const letGo = useUnsaved(token !== null)
  const fresh = useFresh((error) => setFailure(saveFailure(error)))
  const create = (expiresInDays: number | null) => {
    setFailure(null)
    void fresh.run(async () => {
      const created = await createAccessKey({
        name: uniqueName(
          phone ? 'Téléphone' : 'Script',
          taken.map(({ name }) => name),
        ),
        scope,
        expiresInDays,
      })
      haptic.done()
      setToken(created.token)
      setStep('key')
    })
  }
  return (
    <Sheet>
      <PanelPage
        title={titleOf(step, phone)}
        back={
          step === 'duration' && !phone && !fresh.stale
            ? { label: 'Retour à l’accès', onPress: () => setStep('scope') }
            : undefined
        }
        foot={40}
      >
        <Progress steps={phone ? PHONE_STEPS : STEPS} step={step} />
        {fresh.stale ? (
          <Identity
            label={phone ? 'Créer le code' : 'Créer la clé'}
            onDone={fresh.again}
          />
        ) : (
          <>
            {step === 'scope' && (
              <ScopeTable
                onChoose={(chosen) => {
                  haptic.open()
                  setScope(chosen)
                  setStep('duration')
                }}
              />
            )}
            {step === 'duration' && (
              <Durations busy={fresh.busy} onChoose={create} />
            )}
            {step === 'key' && token && (
              <Made
                token={token}
                phone={phone}
                onDone={() => {
                  letGo()
                  leave(puis)
                }}
              />
            )}
          </>
        )}
        <Failure>{failure}</Failure>
      </PanelPage>
    </Sheet>
  )
}
