import { router } from 'expo-router'
import { Check, Eye, KeyRound, Share2, ShieldCheck } from 'lucide-react-native'
import { View } from 'react-native'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { PanelPage } from '#/ui/PanelPage'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { dataKeyQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { shareText } from '#/lib/share-text'
import { BlurredCode } from '#/settings/CodePreview'
import { useRecoveryKey } from '#/settings/use-recovery-key'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { RECOVERY_KEY_PANEL } from '@capi/shared/security'
import { useQuery } from '@tanstack/react-query'

/**
 * « Code anti-oubli » (ADR 0011 B1, #745), a half panel opened straight on
 * its creation (#1288): the one key that opens the encrypted data when the
 * password is forgotten. Three steps: make it (a sign-in of the last five
 * minutes, asked when older), keep it, type it back. The key is held only
 * in this panel's state, never stored; a new one replaces the one before,
 * which the panel says first when one is already kept.
 */
export default function RecoveryKeyPanel() {
  const theme = useTheme()
  const kept = useQuery(dataKeyQuery).data?.recoveryKey === 'confirmed'
  const recovery = useRecoveryKey()
  const { step, key, typed, setTyped, failure, checking, fresh, make, show } =
    recovery
  // Shown once: leaving before it is typed back loses it.
  const letGo = useUnsaved(key !== null)
  const check = async () => {
    if (!(await recovery.check())) return
    letGo()
    router.back()
  }
  const create = () =>
    kept
      ? ask({
          title: 'Créer un nouveau code ?',
          about: 'Il remplace l’ancien, qui ne marchera plus.',
          action: 'Nouveau code',
          cancel: 'Annuler',
          run: make,
        })
      : make()
  return (
    <Sheet>
      <PanelPage title={RECOVERY_KEY_PANEL.title} foot={40}>
        {fresh.stale ? (
          <Identity label="Créer mon code" onDone={fresh.again} />
        ) : (
          <>
            {step === 'create' ? (
              <>
                <BlurredCode big />
                <T size={19} weight={600} style={{ textAlign: 'center' }}>
                  {RECOVERY_KEY_PANEL.create.replace('? ', '?\n')}
                </T>
              </>
            ) : (
              <T color={theme.muted} style={{ textAlign: 'center' }}>
                {RECOVERY_KEY_PANEL[step]}
              </T>
            )}
            {step === 'create' && (
              <Button
                icon={kept ? KeyRound : ShieldCheck}
                label={kept ? 'Nouveau code' : 'Créer mon code'}
                busy={fresh.busy}
                onPress={create}
              />
            )}
            {step === 'keep' && key && (
              <>
                <Card
                  accessible
                  accessibilityLabel="Code anti-oubli"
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
                    void shareText(`Capi · code anti-oubli\n\n${key}\n`)
                  }}
                />
                <Button
                  icon={Check}
                  label="Je l’ai noté"
                  onPress={() => {
                    haptic.open()
                    show('check')
                  }}
                />
              </>
            )}
            {step === 'check' && (
              <>
                <TextField
                  icon={KeyRound}
                  label="XXXX-XXXX-…"
                  accessibilityLabel="Code anti-oubli"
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
                    label="Le revoir"
                    onPress={() => show('keep')}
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
