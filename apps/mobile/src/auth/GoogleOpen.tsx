import { KeyRound, LockKeyholeOpen } from 'lucide-react-native'
import { useState } from 'react'
import { Button } from '#/ui/Button'
import { TextField } from '#/ui/TextField'
import { Failure } from './AuthFrame'
import { mustRestart } from './failure'
import { openWithPassword } from './google'
import type { GoogleStep } from './google-answer'
import { useAttempt } from './use-attempt'

/** Back from Google (ADR 0012): the password opens the data, no code asked. */
export function GoogleOpen({
  step,
  onSignedIn,
  onRestart,
}: {
  step: GoogleStep
  onSignedIn: () => Promise<void>
  onRestart: () => void
}) {
  const [password, setPassword] = useState('')
  const { busy, failure, run } = useAttempt()
  const open = () =>
    void run(
      async () => {
        await openWithPassword(step, password)
        await onSignedIn()
      },
      'Mot de passe incorrect',
      (error) => {
        if (!mustRestart(error)) return false
        onRestart()
        return true
      },
    )
  return (
    <>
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
          if (password) open()
        }}
      />
      <Failure>{failure}</Failure>
      <Button
        icon={LockKeyholeOpen}
        label="Ouvrir"
        busy={busy}
        disabled={!password}
        onPress={open}
      />
    </>
  )
}
