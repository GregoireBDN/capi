import { KeyRound, Mail, Smartphone } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import {
  secondFactorControllerSendEmail,
  secondFactorControllerVerify,
} from '#/api'
import type { SecondFactorChallengeDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { CodeBoxes } from '#/ui/CodeBoxes'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'
import { Failure } from './AuthFrame'
import { mustRestart } from './failure'
import { useAttempt } from './use-attempt'

type Method = 'app' | 'email' | 'recovery'

const METHODS: Record<
  Method,
  { label: string; tone: Tone; icon: LucideIcon; field: string }
> = {
  app: {
    label: 'Authentificateur',
    tone: 'chart7',
    icon: Smartphone,
    field: 'Code de l’app',
  },
  email: {
    label: 'Code par email',
    tone: 'chart1',
    icon: Mail,
    field: 'Code reçu par email',
  },
  recovery: {
    label: 'Code de récupération',
    tone: 'chart4',
    icon: KeyRound,
    field: 'Code de récupération',
  },
}
const RECOVERY_LENGTH = 10
const RESEND_AFTER_MS = 30_000

/**
 * After the password (#566): the methods first, then the one chosen alone.
 * The email's code leaves once the email is chosen. Face ID comes with the
 * passkeys (#1351).
 */
export function SecondStep({
  challenge: { token, totp },
  onSignedIn,
  onRestart,
}: {
  challenge: SecondFactorChallengeDto
  onSignedIn: () => Promise<void>
  /** The step expired: back to the password. */
  onRestart: () => void
}) {
  const [method, setMethod] = useState<Method | null>(null)
  const [demoCode, setDemoCode] = useState<string>()
  const { busy, failure, setFailure, run } = useAttempt()

  const expired = (error: unknown) => {
    if (!mustRestart(error)) return false
    onRestart()
    return true
  }
  const sendEmail = () =>
    run(
      async () => {
        const { data } = await secondFactorControllerSendEmail<true>({
          body: { token },
        })
        setDemoCode(data.demoCode)
      },
      'L’email n’est pas parti, réessaie',
      expired,
    )
  const verify = (code: string) =>
    run(
      async () => {
        await secondFactorControllerVerify<true>({ body: { token, code } })
        await onSignedIn()
      },
      'Code incorrect',
      expired,
    )
  const choose = async (chosen: Method) => {
    haptic.open()
    if (chosen === 'email' && !(await sendEmail())) return
    setMethod(chosen)
  }

  if (!method)
    return (
      <Methods
        offered={totp ? ['app', 'email', 'recovery'] : ['email', 'recovery']}
        busy={busy}
        failure={failure}
        onChoose={(chosen) => void choose(chosen)}
      />
    )
  return (
    <>
      <Chosen method={method} />
      {method === 'recovery' ? (
        <RecoveryCode busy={busy} onSubmit={(code) => void verify(code)} />
      ) : (
        <CodeBoxes label={METHODS[method].field} onComplete={verify} />
      )}
      {method === 'email' && demoCode && (
        <T size={16} tabular style={{ textAlign: 'center' }}>
          Code démo : {demoCode}
        </T>
      )}
      <Failure>{failure}</Failure>
      <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
        {method === 'email' && <Resend send={sendEmail} />}
        <TextLink
          label="Autre méthode"
          onPress={() => {
            setFailure(null)
            setMethod(null)
          }}
        />
      </View>
    </>
  )
}

function Methods({
  offered,
  busy,
  failure,
  onChoose,
}: {
  offered: Method[]
  busy: boolean
  failure: string | null
  onChoose: (method: Method) => void
}) {
  const theme = useTheme()
  return (
    <>
      <T
        size={22}
        weight={600}
        accessibilityRole="header"
        style={{ textAlign: 'center' }}
      >
        Double authentification
      </T>
      <T color={theme.muted} style={{ textAlign: 'center' }}>
        Confirme que c’est bien toi.
      </T>
      <View
        pointerEvents={busy ? 'none' : 'auto'}
        style={{ opacity: busy ? 0.5 : 1 }}
      >
        {offered.map((each) => (
          <Row
            key={each}
            leading={
              <Disc
                icon={METHODS[each].icon}
                color={theme[METHODS[each].tone]}
                size={44}
              />
            }
            title={METHODS[each].label}
            onPress={() => onChoose(each)}
          />
        ))}
      </View>
      <Failure>{failure}</Failure>
    </>
  )
}

function Chosen({ method }: { method: Method }) {
  const theme = useTheme()
  const { icon, label, tone } = METHODS[method]
  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <Disc icon={icon} color={theme[tone]} size={60} />
      <T size={22} weight={600} accessibilityRole="header">
        {label}
      </T>
    </View>
  )
}

function RecoveryCode({
  busy,
  onSubmit,
}: {
  busy: boolean
  onSubmit: (code: string) => void
}) {
  const [code, setCode] = useState('')
  return (
    <>
      <TextField
        icon={KeyRound}
        label="xxxxx-xxxxx"
        accessibilityLabel={METHODS.recovery.field}
        value={code}
        onChange={setCode}
        autoCapitalize="none"
        autoComplete="off"
        autoFocus
      />
      <Button
        label="Valider"
        busy={busy}
        disabled={code.replace(/[^a-z0-9]/gi, '').length < RECOVERY_LENGTH}
        onPress={() => onSubmit(code.trim())}
      />
    </>
  )
}

/** « Renvoyer », quiet for 30 seconds after each send. */
function Resend({ send }: { send: () => Promise<boolean> }) {
  const [waiting, setWaiting] = useState(false)
  return (
    <TextLink
      label={waiting ? 'Envoyé' : 'Renvoyer'}
      disabled={waiting}
      onPress={() => {
        setWaiting(true)
        void send().then((sent) => {
          if (sent) setTimeout(() => setWaiting(false), RESEND_AFTER_MS)
          else setWaiting(false)
        })
      }}
    />
  )
}
