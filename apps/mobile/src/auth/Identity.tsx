import { KeyRound, ShieldCheck } from 'lucide-react-native'
import { useState } from 'react'
import type { SecondFactorChallengeDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { queryClient, signedIn, useMe } from '#/lib/queries'
import { Button } from '#/ui/Button'
import { TextField } from '#/ui/TextField'
import { Failure } from './AuthFrame'
import { SecondStep } from './SecondStep'
import { signInAgain } from './sign-in-again'
import { useAttempt } from './use-attempt'

/**
 * « C’est bien toi ? »: the password, then the second step when the account
 * has one. The API takes some changes only after a sign-in of the last five
 * minutes (password, devices, recovery key, deleting the account); this
 * signs in again without leaving the screen, then `onDone` goes on. Face ID
 * comes with the passkeys (#1351).
 */
export function Identity({
  label = 'Confirmer',
  onDone,
}: {
  /** What the key reads: what happens next. */
  label?: string
  onDone: () => void | Promise<void>
}) {
  const me = useMe().data
  const [password, setPassword] = useState('')
  const [challenge, setChallenge] = useState<SecondFactorChallengeDto | null>(
    null,
  )
  const { busy, failure, setFailure, run } = useAttempt()
  /** Signed in again: this session is the new one, with its data key. */
  const proven = async () => {
    await signedIn()
    await queryClient.invalidateQueries({ queryKey: ['data-key'] })
    haptic.done()
    await onDone()
  }
  const send = () =>
    void run(async () => {
      const second = await signInAgain(me?.email ?? '', password)
      if (second) return setChallenge(second)
      await proven()
    }, 'Mot de passe incorrect')
  if (challenge)
    return (
      <SecondStep
        challenge={challenge}
        onSignedIn={proven}
        onRestart={() => {
          setChallenge(null)
          setFailure('L’étape a expiré, recommence')
        }}
      />
    )
  return (
    <>
      <TextField
        icon={KeyRound}
        label="Mot de passe"
        secret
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
      <Failure>{failure}</Failure>
      <Button
        icon={ShieldCheck}
        label={label}
        busy={busy}
        disabled={!password || !me}
        onPress={send}
      />
    </>
  )
}
