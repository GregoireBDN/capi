import {
  documentErrorMessage,
  STILL_LOCKED,
  vaultLockedReason,
} from '@capi/shared/documents'
import { router } from 'expo-router'
import { KeyRound, LockKeyhole, LockKeyholeOpen } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import type { SecondFactorChallengeDto } from '#/api/types.gen'
import { Failure } from '#/auth/AuthFrame'
import { SecondStep } from '#/auth/SecondStep'
import { useAttempt } from '#/auth/use-attempt'
import { signInAgain } from '#/auth/sign-in-again'
import { markVaultYes } from '#/documents/flight'
import { unlockVault } from '#/documents/queries'
import { haptic } from '#/lib/haptics'
import { queryClient, signedIn, useMe } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'

/**
 * « Ouvrir le coffre » with the password (#789): the API opens the vault
 * only after a sign-in of the last five minutes by a session that holds
 * the data key, so the password signs in again here, with its second step
 * when the account has one, then the vault opens for five minutes.
 */
export default function OpenVault() {
  const theme = useTheme()
  const me = useMe().data
  const [password, setPassword] = useState('')
  const [challenge, setChallenge] = useState<SecondFactorChallengeDto | null>(
    null,
  )
  const { busy, failure, setFailure, run } = useAttempt()

  /** Signed in again: the vault opens, or says why it stays shut. */
  const open = async () => {
    await signedIn()
    await queryClient.invalidateQueries({ queryKey: ['data-key'] })
    try {
      // The folder flies open on the page as the panel leaves.
      markVaultYes()
      await unlockVault()
      haptic.done()
      router.back()
    } catch (error) {
      haptic.refused()
      setChallenge(null)
      const refused = refusal(error)
      const reason = vaultLockedReason(refused)
      // Still locked right after the password: say so, never loop.
      setFailure(
        reason === 'key' || reason === 'no-key'
          ? `${STILL_LOCKED[reason].title} ${STILL_LOCKED[reason].description}`
          : documentErrorMessage(refused),
      )
    }
  }
  const send = () =>
    void run(async () => {
      const second = await signInAgain(me?.email ?? '', password)
      if (second) return setChallenge(second)
      await open()
    }, 'Mot de passe incorrect')

  return (
    <Sheet>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 18,
          paddingTop: 34,
          paddingBottom: 170,
          gap: 18,
        }}
      >
        <View style={{ alignItems: 'center', gap: 12 }}>
          <Disc icon={LockKeyhole} color={theme.primary} size={68} />
          <T size={22} weight={600} accessibilityRole="header">
            Ouvrir le coffre
          </T>
          <T color={theme.muted} style={{ textAlign: 'center' }}>
            Ton mot de passe, puis cinq minutes d’ouverture.
          </T>
        </View>
        {challenge ? (
          <SecondStep
            challenge={challenge}
            onSignedIn={open}
            onRestart={() => {
              setChallenge(null)
              setFailure('L’étape a expiré, recommence')
            }}
          />
        ) : (
          <TextField
            icon={KeyRound}
            label="Mot de passe"
            secret
            autoFocus
            value={password}
            onChange={setPassword}
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => {
              if (password) send()
            }}
          />
        )}
        <Failure>{failure}</Failure>
      </ScrollView>
      {!challenge && (
        <KeyboardDock>
          <Button
            icon={LockKeyholeOpen}
            label="Ouvrir"
            busy={busy}
            disabled={!password || !me}
            onPress={send}
          />
        </KeyboardDock>
      )}
    </Sheet>
  )
}
