import { RECOVERY_KEY_PREVIEW, RECOVERY_KEY_WORDS } from '@capi/shared/security'
import { KeyRound, Share2 } from 'lucide-react-native'
import { Platform, View } from 'react-native'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { haptic } from '#/lib/haptics'
import { shareText } from '#/lib/share-text'
import { useTheme } from '#/lib/theme'
import { useRecoveryKey } from '#/settings/use-recovery-key'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { Key, Title } from './parts'
import { Rise } from './Stage'

/** The code not made yet: its drawing, out of focus. */
const BLURRED = Platform.select({
  web: { filter: 'blur(5px)' },
  default: { filter: [{ blur: 5 }] },
})

/**
 * The welcome's last screen, the recovery key (#1568, the owner,
 * 2026-12-28: part of the welcome and in its design, never a panel over
 * the app; a new user must see why; never in the way). Why in everyday
 * words (« code », never « chiffré ») over the code itself, blurred while
 * it is not made (his choice, « Le code flouté »), then the key's usual
 * steps on the blue: make it, keep it, type it back. « Plus tard » leaves at once; the key then waits
 * in Réglages › Sécurité.
 */
export function KeyStep({ onDone }: { onDone: () => void }) {
  const theme = useTheme()
  const recovery = useRecoveryKey('Code de secours gardé')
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
              <Card style={{ padding: 16, gap: 10, alignItems: 'center' }}>
                <T size={13} weight={600} color={theme.muted}>
                  {RECOVERY_KEY_PREVIEW.label}
                </T>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[
                    {
                      alignSelf: 'stretch',
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      rowGap: 10,
                    },
                    BLURRED,
                  ]}
                >
                  {RECOVERY_KEY_PREVIEW.groups.map((group) => (
                    <T
                      key={group}
                      size={17}
                      weight={600}
                      tabular
                      style={{ width: '25%', textAlign: 'center' }}
                    >
                      {group}
                    </T>
                  ))}
                </View>
                <T weight={500} style={{ textAlign: 'center' }}>
                  {RECOVERY_KEY_PREVIEW.about}
                </T>
              </Card>
            </Rise>
          )}
          {step === 'keep' && key && (
            <Card
              accessible
              accessibilityLabel="Code de secours"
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
          )}
          {step === 'check' && (
            <Card style={{ padding: 8 }}>
              <TextField
                icon={KeyRound}
                label="XXXX-XXXX-…"
                accessibilityLabel="Code de secours"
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
      {!fresh.stale && (
        <View style={{ gap: 8, marginTop: 'auto' }}>
          {step === 'create' && (
            <>
              <Key
                label={words.action}
                busy={fresh.busy}
                onPress={recovery.make}
              />
              <Key quiet label={words.other} onPress={onDone} />
            </>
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
                  void shareText(`Capi · code de secours\n\n${key}\n`)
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
        </View>
      )}
    </>
  )
}
