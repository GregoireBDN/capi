import {
  DELETE_WORD,
  DELETED_WHEN,
  isDeleteWord,
  LAST_ADMIN,
} from '@capi/shared/profile'
import { router } from 'expo-router'
import { Archive, Keyboard, ScanFace, Trash2 } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { haptic } from '#/lib/haptics'
import { signOut } from '#/lib/queries'
import { needsFreshSignIn } from '#/lib/refusal'
import { ApiError } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { deleteAccount } from './queries'
import { Head, Progress } from './Steps'
import type { StepMark } from './Steps'

type Step = 'what' | 'you' | 'type'

const STEPS: readonly StepMark<Step>[] = [
  { key: 'what', label: 'Effacé', icon: Trash2 },
  { key: 'you', label: 'Toi', icon: ScanFace },
  { key: 'type', label: 'Taper', icon: Keyboard },
]
/** Each moment's icon: today in Capi, then the backups. */
const WHEN_ICONS = [Trash2, Archive] as const
const CONFLICT = 409

/** Today in Capi, then the backups: a small timeline, a date and two words. */
function When() {
  const theme = useTheme()
  return (
    <View style={{ alignSelf: 'center', gap: 18 }}>
      {DELETED_WHEN.map(({ figure, caption, now }, index) => (
        <View
          key={caption}
          accessible
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}
        >
          <Disc
            icon={WHEN_ICONS[index]}
            size={40}
            solid={now}
            color={now ? theme.destructive : theme.muted}
          />
          <View>
            <T size={19} weight={600}>
              {figure}
            </T>
            <T size={16} color={theme.muted}>
              {caption}
            </T>
          </View>
        </View>
      ))}
    </View>
  )
}

/**
 * Deleting the account in three steps (the owner's « A · Une page, 3
 * étapes », #786): what goes, the password every time (even right after
 * signing in), then typing « SUPPRIMER ». Only then the delete; the API
 * still wants a sign-in of the last five minutes, so a last step left open
 * longer goes back to the password.
 */
export function DeleteSteps() {
  const theme = useTheme()
  const [step, setStep] = useState<Step>('what')
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function remove() {
    setBusy(true)
    setFailure(null)
    try {
      await deleteAccount()
    } catch (error) {
      haptic.refused()
      setBusy(false)
      if (needsFreshSignIn(error)) return setStep('you')
      return setFailure(
        error instanceof ApiError && error.status === CONFLICT
          ? LAST_ADMIN
          : 'Compte pas supprimé, réessaie',
      )
    }
    haptic.done()
    await signOut()
  }

  return (
    <>
      <Progress steps={STEPS} step={step} />
      <Card style={{ padding: 22, paddingVertical: 30, gap: 22 }}>
        {step === 'what' && (
          <>
            <Head icon={Trash2} color={theme.destructive}>
              Tout sera effacé
            </Head>
            <When />
            <View style={{ gap: 8 }}>
              <Button
                kind="danger"
                label="Continuer"
                onPress={() => {
                  haptic.open()
                  setStep('you')
                }}
              />
              <Button
                kind="quiet"
                label="Annuler"
                onPress={() => router.back()}
              />
            </View>
          </>
        )}
        {step === 'you' && (
          <>
            <Head icon={ScanFace} color={theme.primary}>
              C’est bien toi ?
            </Head>
            <Identity onDone={() => setStep('type')} />
          </>
        )}
        {step === 'type' && (
          <>
            <Head icon={Keyboard} color={theme.destructive}>
              {`Tape ${DELETE_WORD}`}
            </Head>
            <TextField
              icon={Keyboard}
              label={DELETE_WORD}
              value={word}
              onChange={setWord}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
            />
            <Failure>{failure}</Failure>
            <Button
              kind="danger"
              icon={Trash2}
              label="Supprimer définitivement"
              busy={busy}
              disabled={!isDeleteWord(word)}
              onPress={() => void remove()}
            />
          </>
        )}
      </Card>
    </>
  )
}
