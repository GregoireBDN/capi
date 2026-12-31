import { KEY_DURATIONS, uniqueName } from '@capi/shared/accesses'
import type { AccessScope } from '@capi/shared/accesses'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Check, Clock, KeyRound, Share2, Shield } from 'lucide-react-native'
import { useState } from 'react'
import { Shown } from '#/assistants/Bits'
import { accessKeysQuery, createAccessKey } from '#/assistants/queries'
import { ScopeTable } from '#/assistants/ScopeTable'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { useFresh } from '#/auth/use-fresh'
import { PanelPage } from '#/ui/PanelPage'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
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
const TITLES: Record<Step, string> = {
  scope: 'Que peut faire ce script ?',
  duration: 'Pour combien de temps ?',
  key: 'Ta clé',
}

/** The key, shown once. */
function Made({ token, onDone }: { token: string; onDone: () => void }) {
  const theme = useTheme()
  return (
    <>
      <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
        Elle ne sera plus jamais affichée.
      </T>
      <Shown label="Clé d’accès">{token}</Shown>
      <Button
        kind="quiet"
        icon={Share2}
        label="Garder ailleurs"
        onPress={() => {
          haptic.open()
          void shareText(token)
        }}
      />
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
 * « Nouvelle clé » (`?pour=script`), a half panel, one decision a page
 * (#329): what it may do, for how long, then the key, shown once and held
 * only in this panel's state. The API wants a sign-in of the last five
 * minutes, asked when older. The phone's own is made in Saisie automatique
 * (`capture/InstallStep`, #1821).
 */
export default function NewKeyPanel() {
  const taken = useQuery(accessKeysQuery).data ?? []
  const [step, setStep] = useState<Step>('scope')
  const [scope, setScope] = useState<AccessScope>('read')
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
          'Script',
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
        title={TITLES[step]}
        back={
          step === 'duration' && !fresh.stale
            ? { label: 'Retour à l’accès', onPress: () => setStep('scope') }
            : undefined
        }
        foot={40}
      >
        <Progress steps={STEPS} step={step} />
        {fresh.stale ? (
          <Identity label="Créer la clé" onDone={fresh.again} />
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
                onDone={() => {
                  letGo()
                  router.back()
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
