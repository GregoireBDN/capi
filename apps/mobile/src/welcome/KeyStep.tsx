import {
  RECOVERY_KEY_NEW,
  RECOVERY_KEY_REPLACES,
  RECOVERY_KEY_WORDS,
} from '@capi/shared/security'
import { KeyRound, Share2 } from 'lucide-react-native'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { haptic } from '#/lib/haptics'
import { shareText } from '#/lib/share-text'
import { CodePreview, CodeShown } from '#/settings/CodePreview'
import { useRecoveryKey } from '#/settings/use-recovery-key'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { useInk } from './ink'
import { Key, Title } from './parts'
import { Foot, Rise } from './Stage'

/**
 * The welcome's last screen, the recovery key (#1568, the owner,
 * 2026-12-28: part of the welcome and in its design, never a panel over
 * the app; a new user must see why; never in the way). Why in everyday
 * words (« code », never « chiffré ») over the code itself, blurred while
 * it is not made (his choice, « Le code flouté »), then the key's usual
 * steps on the blue: make it, keep it, type it back. « Plus tard » leaves
 * at once; the key then waits in Réglages › Sécurité, which opens this
 * same screen (`/cle-de-secours`, the owner, 2026-12-31: asked at sign-up
 * only, never again by itself), where a kept code is replaced.
 */
export function KeyStep({
  replaces = false,
  onDone,
}: {
  /** A code is already kept: the new one replaces it, said before. */
  replaces?: boolean
  onDone: () => void
}) {
  const recovery = useRecoveryKey('Code anti-oubli gardé')
  const ink = useInk()
  const { step, key, fresh } = recovery
  const words = RECOVERY_KEY_WORDS[step]
  const check = async () => {
    if (await recovery.check()) onDone()
  }
  return (
    <>
      <Rise at={0}>
        <Title title={words.title} note={words.note} />
      </Rise>
      {fresh.stale ? (
        <Card style={{ padding: 12, gap: 12 }}>
          <Identity label="Créer mon code" onDone={fresh.again} />
        </Card>
      ) : (
        <>
          {step === 'create' && (
            <Rise at={1}>
              <CodePreview />
            </Rise>
          )}
          {step === 'create' && replaces && (
            <T weight={500} color={ink.text} style={{ textAlign: 'center' }}>
              {RECOVERY_KEY_REPLACES}
            </T>
          )}
          {step === 'keep' && key && <CodeShown code={key} />}
          {step === 'check' && (
            <Card style={{ padding: 8 }}>
              <TextField
                icon={KeyRound}
                label="XXXX-XXXX-…"
                accessibilityLabel="Code anti-oubli"
                value={recovery.typed}
                onChange={recovery.setTyped}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                returnKeyType="go"
                onSubmitEditing={() => void check()}
              />
            </Card>
          )}
        </>
      )}
      <Failure>{recovery.failure}</Failure>
      {fresh.stale && <Foot>{null}</Foot>}
      {!fresh.stale && (
        <Foot>
          {step === 'create' && (
            <CreateKeys
              replaces={replaces}
              busy={fresh.busy}
              onMake={recovery.make}
              onLater={onDone}
            />
          )}
          {step === 'keep' && key && (
            <>
              <Key
                label={words.action}
                onPress={() => {
                  haptic.open()
                  recovery.show('check')
                }}
              />
              <Key
                quiet
                icon={Share2}
                label={words.other}
                onPress={() => {
                  haptic.open()
                  void shareText(`Capi · code anti-oubli\n\n${key}\n`)
                }}
              />
            </>
          )}
          {step === 'check' && (
            <>
              <Key
                label={words.action}
                busy={recovery.checking}
                disabled={recovery.typed.trim() === ''}
                onPress={() => void check()}
              />
              <Key
                quiet
                label={words.other}
                onPress={() => recovery.show('keep')}
              />
            </>
          )}
        </Foot>
      )}
    </>
  )
}

/** The first screen's keys: make the code, or leave it for later. */
function CreateKeys({
  replaces,
  busy,
  onMake,
  onLater,
}: {
  replaces: boolean
  busy: boolean
  onMake: () => void
  onLater: () => void
}) {
  return (
    <>
      <Key
        label={replaces ? RECOVERY_KEY_NEW : RECOVERY_KEY_WORDS.create.action}
        busy={busy}
        onPress={onMake}
      />
      {!replaces && (
        <Key quiet label={RECOVERY_KEY_WORDS.create.other} onPress={onLater} />
      )}
    </>
  )
}
