import { useState } from 'react'
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api, ApiError } from '../lib/api'
import { haptic } from '../lib/haptics'
import { signedIn } from '../lib/queries'
import { useTheme } from '../lib/theme'
import type { LoginResult, SecondFactor } from '../lib/types'
import { Button } from '../ui/Button'
import { face, T } from '../ui/T'

const DEMO = { email: 'usertest@finances.test', password: 'usertest' }

function messageOf(error: unknown): string {
  const status = error instanceof ApiError ? error.status : 0
  if (status === 0) return 'Capi ne répond pas. Tailscale est allumé ?'
  if (status === 429) return 'Trop d’essais, attends un peu'
  if (status === 401) return 'Ça ne correspond pas'
  // After a failure the API asks for a proof of work the trial does not do.
  return 'Refusé, réessaie dans 15 minutes'
}

/**
 * The same sign-in as the web app: the password, then the second step when
 * the account has one (the staging demo account does not).
 */
export default function SignIn() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<SecondFactor | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (reason) {
      haptic.refused()
      setError(messageOf(reason))
    }
    setBusy(false)
  }

  const signIn = (body: { email: string; password: string }) =>
    run(async () => {
      const result = await api<LoginResult>('/auth/login', {
        method: 'POST',
        body,
      })
      if (result.secondFactor) return setStep(result.secondFactor)
      haptic.done()
      await signedIn()
    })

  const sendCode = (token: string) =>
    run(async () => {
      await api('/auth/second-factor/email', {
        method: 'POST',
        body: { token },
      })
      haptic.key()
    })

  const verify = (token: string) =>
    run(async () => {
      await api('/auth/second-factor/verify', {
        method: 'POST',
        body: { token, code: code.trim() },
      })
      haptic.done()
      await signedIn()
    })

  const field = {
    height: 56,
    borderRadius: 18,
    paddingHorizontal: 18,
    fontSize: 19,
    fontFamily: face(500),
    color: theme.foreground,
    backgroundColor: theme.card,
  }
  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{ flex: 1, backgroundColor: theme.background }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          gap: 14,
          padding: 24,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
        }}
      >
        <T size={48} weight={700} color={theme.primary}>
          Capi
        </T>
        <View style={{ height: 12 }} />
        {step ? (
          <>
            <Button
              quiet
              label="Code par email"
              onPress={() => void sendCode(step.token)}
              busy={busy}
            />
            <TextInput
              style={field}
              value={code}
              onChangeText={setCode}
              placeholder={step.totp ? 'Code (email ou app)' : 'Code'}
              placeholderTextColor={theme.muted}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoFocus
            />
            <Button
              label="Continuer"
              onPress={() => void verify(step.token)}
              busy={busy}
            />
          </>
        ) : (
          <>
            <Button
              label="Compte démo"
              onPress={() => void signIn(DEMO)}
              busy={busy}
            />
            <View style={{ height: 12 }} />
            <TextInput
              style={field}
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              placeholderTextColor={theme.muted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="username"
            />
            <TextInput
              style={field}
              value={password}
              onChangeText={setPassword}
              placeholder="Mot de passe"
              placeholderTextColor={theme.muted}
              secureTextEntry
              textContentType="password"
              onSubmitEditing={() => void signIn({ email, password })}
            />
            <Button
              quiet
              label="Se connecter"
              onPress={() => void signIn({ email: email.trim(), password })}
              busy={busy}
            />
          </>
        )}
        {error && (
          <T
            size={16}
            weight={500}
            color={theme.destructive}
            style={{ textAlign: 'center' }}
            accessibilityRole="alert"
          >
            {error}
          </T>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
