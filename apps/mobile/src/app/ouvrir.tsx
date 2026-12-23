import { router } from 'expo-router'
import { KeyRound, LockKeyhole, LockKeyholeOpen } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { Failure } from '#/auth/AuthFrame'
import { useAttempt } from '#/auth/use-attempt'
import { haptic } from '#/lib/haptics'
import { openData } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'

/**
 * The session is open but not the data key (#745): labels read « Verrouillé »
 * and nothing can be written. The password opens it here, without signing
 * out; closing the panel leaves things as they are.
 */
export default function OpenData() {
  const theme = useTheme()
  const [password, setPassword] = useState('')
  const { busy, failure, run } = useAttempt()
  const open = () =>
    void run(async () => {
      await openData(password)
      haptic.done()
      router.back()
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
            Données verrouillées
          </T>
          <T color={theme.muted} style={{ textAlign: 'center' }}>
            Ton mot de passe les ouvre sur ce téléphone.
          </T>
        </View>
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
      </ScrollView>
      <KeyboardDock>
        <Button
          icon={LockKeyholeOpen}
          label="Ouvrir"
          busy={busy}
          disabled={!password}
          onPress={open}
        />
      </KeyboardDock>
    </Sheet>
  )
}
