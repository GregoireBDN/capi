import { sameRecoveryKey } from '@capi/shared/security'
import { router } from 'expo-router'
import {
  Check,
  Download,
  Eye,
  KeyRound,
  Share2,
  ShieldCheck,
} from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { useFresh } from '#/auth/use-fresh'
import { PanelPage } from '#/budget/PanelPage'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { dataKeyQuery } from '#/lib/queries'
import { ApiError } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import {
  confirmRecoveryKey,
  createRecoveryKey,
} from '#/settings/security-queries'
import { shareText } from '#/settings/share-text'
import { Progress } from '#/settings/Steps'
import type { StepMark } from '#/settings/Steps'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { toast } from '#/ui/Toast'
import { useQuery } from '@tanstack/react-query'

type Step = 'create' | 'keep' | 'check'

const STEPS: readonly StepMark<Step>[] = [
  { key: 'create', label: 'Créer', icon: KeyRound },
  { key: 'keep', label: 'Ranger', icon: Download },
  { key: 'check', label: 'Vérifier', icon: Check },
]
const WORDS: Record<Step, string> = {
  create: 'Mot de passe oublié ? Elle seule rouvre tes libellés et tes notes.',
  keep: 'Garde-la hors de Capi : gestionnaire de mots de passe ou papier.',
  check: 'Retape-la ou colle-la.',
}
const WRONG_KEY = 400

/**
 * « Clé de secours » (ADR 0011 B1, #745), a half panel opened straight on
 * its creation (#1288): the one key that opens the encrypted data when the
 * password is forgotten. Three steps: make it (a sign-in of the last five
 * minutes, asked when older), keep it, type it back. The key is held only
 * in this panel's state, never stored; a new one replaces the one before,
 * which the panel says first when one is already kept.
 */
export default function RecoveryKeyPanel() {
  const theme = useTheme()
  const kept = useQuery(dataKeyQuery).data?.recoveryKey === 'confirmed'
  const [step, setStep] = useState<Step>('create')
  const [key, setKey] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [failure, setFailure] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  // Shown once: leaving before it is typed back loses it.
  const letGo = useUnsaved(key !== null)
  const fresh = useFresh(() => setFailure('Clé pas créée, réessaie'))
  const make = () => {
    setFailure(null)
    void fresh.run(async () => {
      setKey(await createRecoveryKey())
      haptic.done()
      setStep('keep')
    })
  }
  const create = () =>
    kept
      ? ask({
          title: 'Créer une nouvelle clé ?',
          about: 'Elle remplace l’ancienne, qui ne marchera plus.',
          action: 'Nouvelle clé',
          cancel: 'Annuler',
          run: make,
        })
      : make()
  async function check() {
    if (!key) return
    if (!sameRecoveryKey(typed, key)) {
      haptic.refused()
      return setFailure('Ce n’est pas la bonne clé')
    }
    setFailure(null)
    setChecking(true)
    try {
      await confirmRecoveryKey(typed)
      haptic.done()
      toast({ text: 'Clé de secours rangée' })
      letGo()
      router.back()
    } catch (error) {
      haptic.refused()
      setFailure(
        error instanceof ApiError && error.status === WRONG_KEY
          ? 'Ce n’est pas la bonne clé'
          : 'Pas vérifiée, réessaie',
      )
      setChecking(false)
    }
  }
  return (
    <Sheet>
      <PanelPage title="Clé de secours" foot={40}>
        <Progress steps={STEPS} step={step} />
        {fresh.stale ? (
          <Identity label="Créer ma clé" onDone={fresh.again} />
        ) : (
          <>
            <T color={theme.muted} style={{ textAlign: 'center' }}>
              {WORDS[step]}
            </T>
            {step === 'create' && (
              <Button
                icon={kept ? KeyRound : ShieldCheck}
                label={kept ? 'Nouvelle clé' : 'Créer ma clé'}
                busy={fresh.busy}
                onPress={create}
              />
            )}
            {step === 'keep' && key && (
              <>
                <Card
                  accessible
                  accessibilityLabel="Clé de secours"
                  style={{
                    padding: 16,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    rowGap: 10,
                  }}
                >
                  {key.split('-').map((group, index) => (
                    <T
                      key={index}
                      size={17}
                      weight={600}
                      tabular
                      selectable
                      style={{ width: '25%', textAlign: 'center' }}
                    >
                      {group}
                    </T>
                  ))}
                </Card>
                <Button
                  kind="quiet"
                  icon={Share2}
                  label="Garder ailleurs"
                  onPress={() => {
                    haptic.open()
                    void shareText(`Capi · clé de secours\n\n${key}\n`)
                  }}
                />
                <Button
                  icon={Check}
                  label="Je l’ai rangée"
                  onPress={() => {
                    haptic.open()
                    setStep('check')
                  }}
                />
              </>
            )}
            {step === 'check' && (
              <>
                <TextField
                  icon={KeyRound}
                  label="XXXX-XXXX-…"
                  accessibilityLabel="Clé de secours"
                  value={typed}
                  onChange={setTyped}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  returnKeyType="go"
                  onSubmitEditing={() => void check()}
                />
                <Button
                  icon={Check}
                  label="Vérifier"
                  busy={checking}
                  disabled={typed.trim() === ''}
                  onPress={() => void check()}
                />
                <View style={{ alignItems: 'center' }}>
                  <Button
                    kind="quiet"
                    icon={Eye}
                    label="La revoir"
                    onPress={() => {
                      setFailure(null)
                      setStep('keep')
                    }}
                  />
                </View>
              </>
            )}
          </>
        )}
        <Failure>{failure}</Failure>
      </PanelPage>
    </Sheet>
  )
}
