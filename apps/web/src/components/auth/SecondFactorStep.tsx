import {
  Alert,
  AlertDescription,
  Button,
  Input,
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '@capi/ui'
import {
  ChevronRightIcon,
  KeyRoundIcon,
  MailIcon,
  SmartphoneIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import {
  secondFactorControllerSendEmail,
  secondFactorControllerVerify,
} from '#/api'
import type { SecondFactorChallengeDto } from '#/api/types.gen'
import { isRateLimited, rateLimitMessage } from '#/lib/api-errors'
import { passkeysSupported, signInWithPasskey } from '#/lib/passkeys'
import { FaceIdIcon } from './FaceIdIcon'

type Method = 'faceid' | 'app' | 'email' | 'recovery'

/** Each method's disc: its colour and icon (#566). */
const METHODS: Record<
  Method,
  { label: string; colour: string; icon: ReactNode }
> = {
  faceid: {
    label: 'Face ID',
    colour: 'var(--primary)',
    icon: <FaceIdIcon className="size-6" />,
  },
  app: {
    label: 'App de codes',
    colour: 'var(--chart-7)',
    icon: <SmartphoneIcon className="size-5" />,
  },
  email: {
    label: 'Code par email',
    colour: 'var(--chart-1)',
    icon: <MailIcon className="size-5" />,
  },
  recovery: {
    label: 'Code de secours',
    colour: 'var(--chart-4)',
    icon: <KeyRoundIcon className="size-5" />,
  },
}

/**
 * The second step after the password (#566), as the owner asked: first the
 * methods to choose from (Face ID when the account has a passkey this
 * browser can use, the app when it has one, the email, a recovery code),
 * then the chosen method alone, with « Autre méthode » to come back. The
 * email code goes once the email is chosen. Six digits sign in by
 * themselves. `onSignedIn` runs once the session is open; `onRestart` when
 * the step expired (back to the password).
 */
export function SecondFactorStep({
  challenge,
  onSignedIn,
  onRestart,
}: {
  challenge: SecondFactorChallengeDto
  onSignedIn: () => void | Promise<void>
  onRestart: () => void
}) {
  const [method, setMethod] = useState<Method | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Method | null>(null)
  const [faceId, setFaceId] = useState(false)
  const [demoCode, setDemoCode] = useState<string | null>(null)

  useEffect(
    () => setFaceId(challenge.passkey && passkeysSupported()),
    [challenge.passkey],
  )

  const offered: Method[] = [
    ...(faceId ? (['faceid'] as const) : []),
    ...(challenge.totp ? (['app'] as const) : []),
    'email',
    'recovery',
  ]

  async function sendEmail(): Promise<boolean> {
    const res = await secondFactorControllerSendEmail({
      body: { token: challenge.token },
      throwOnError: false,
    }).catch(() => null)
    if (res?.response?.status === 401) {
      onRestart()
      return false
    }
    if (!res?.response) setError('Connexion impossible. Vérifiez votre réseau.')
    else if (isRateLimited(res.response))
      setError(rateLimitMessage(res.response))
    if (res?.data?.demoCode) setDemoCode(res.data.demoCode)
    return res?.data?.emailSent ?? false
  }

  async function choose(next: Method) {
    setError(null)
    if (next === 'faceid') {
      setPending('faceid')
      const result = await signInWithPasskey()
      setPending(null)
      if (result.status === 'ok') await onSignedIn()
      else if (result.status === 'error') setError(result.message)
      return
    }
    if (next === 'email') {
      setPending('email')
      await sendEmail()
      setPending(null)
    }
    setMethod(next)
  }

  async function verify(value: string): Promise<boolean> {
    setError(null)
    const res = await secondFactorControllerVerify({
      body: { token: challenge.token, code: value },
      throwOnError: false,
    }).catch(() => null)
    if (!res?.response) {
      setError('Connexion impossible. Vérifiez votre réseau.')
    } else if (isRateLimited(res.response)) {
      setError(rateLimitMessage(res.response))
    } else if (res.error) {
      if (JSON.stringify(res.error).includes('Sign in again')) onRestart()
      else setError('Code incorrect')
    } else {
      await onSignedIn()
      return true
    }
    return false
  }

  const errorAlert = error && (
    <Alert variant="destructive">
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  )

  if (method === null) {
    return (
      <div className="space-y-3">
        <p className="font-heading text-center text-lg font-semibold">
          Deuxième étape
        </p>
        <ul className="space-y-2" aria-label="Méthodes">
          {offered.map((each) => (
            <li key={each}>
              <button
                type="button"
                disabled={pending !== null}
                onClick={() => void choose(each)}
                className="bg-muted/60 hover:bg-muted focus-visible:ring-ring/50 rounded-control flex min-h-14 w-full items-center gap-3 px-3 text-left outline-none focus-visible:ring-[3px] disabled:opacity-60"
              >
                <Disc method={each} />
                <span className="flex-1 text-sm font-medium">
                  {METHODS[each].label}
                </span>
                {pending === each ? (
                  <span className="text-muted-foreground text-sm">…</span>
                ) : (
                  <ChevronRightIcon
                    aria-hidden
                    className="text-muted-foreground size-4"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
        {errorAlert}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-2 pt-1">
        <Disc method={method} large />
        <p className="font-heading text-lg font-semibold">
          {METHODS[method].label}
        </p>
      </div>

      {method === 'recovery' ? (
        <RecoveryCodeForm onSubmit={verify} />
      ) : (
        <CodeBoxes
          label={method === 'email' ? 'Code reçu par email' : 'Code de l’app'}
          onComplete={verify}
        />
      )}

      {method === 'email' && demoCode && (
        <p className="text-muted-foreground text-center text-sm">
          Code démo : <span className="font-mono tabular-nums">{demoCode}</span>
        </p>
      )}

      {errorAlert}

      <div className="flex flex-wrap justify-center gap-x-4">
        {method === 'email' && <ResendButton send={sendEmail} />}
        <Button
          type="button"
          variant="secondary"
          link
          size="xs"
          onClick={() => {
            setError(null)
            setMethod(null)
          }}
        >
          Autre méthode
        </Button>
      </div>
    </div>
  )
}

/** A method's round disc in its colour. */
function Disc({ method, large = false }: { method: Method; large?: boolean }) {
  return (
    <span
      aria-hidden
      className={
        large
          ? 'grid size-14 shrink-0 place-items-center rounded-full text-white shadow-sm [&_svg]:size-7'
          : 'grid size-10 shrink-0 place-items-center rounded-full text-white'
      }
      style={{ background: METHODS[method].colour }}
    >
      {METHODS[method].icon}
    </span>
  )
}

/** The six boxes; six digits are sent at once, a wrong code empties them. */
function CodeBoxes({
  label,
  onComplete,
}: {
  label: string
  onComplete: (code: string) => Promise<boolean>
}) {
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  return (
    <div className="flex justify-center">
      <InputOTP
        maxLength={6}
        value={code}
        onChange={setCode}
        onComplete={(value: string) => {
          setPending(true)
          void onComplete(value).then((ok) => {
            setPending(false)
            if (!ok) setCode('')
          })
        }}
        disabled={pending}
        inputMode="numeric"
        pattern="^[0-9]*$"
        // iOS offers the code from Mail or Messages right above the keyboard.
        autoComplete="one-time-code"
        aria-label={label}
        autoFocus
      >
        <InputOTPGroup>
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <InputOTPSlot key={index} index={index} />
          ))}
        </InputOTPGroup>
      </InputOTP>
    </div>
  )
}

function RecoveryCodeForm({
  onSubmit,
}: {
  onSubmit: (code: string) => Promise<boolean>
}) {
  const [value, setValue] = useState('')
  const [pending, setPending] = useState(false)
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault()
        setPending(true)
        void onSubmit(value).then(() => setPending(false))
      }}
    >
      <Input
        aria-label="Code de secours"
        placeholder="xxxxx-xxxxx"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        className="text-center font-mono"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <Button
        type="submit"
        size="lg"
        fullWidth
        loading={pending}
        disabled={value.replace(/[^a-z0-9]/gi, '').length < 10}
      >
        Valider
      </Button>
    </form>
  )
}

/** « Renvoyer », quiet for 30 seconds after each send. */
function ResendButton({ send }: { send: () => Promise<boolean> }) {
  const [waiting, setWaiting] = useState(false)
  return (
    <Button
      type="button"
      variant="secondary"
      link
      size="xs"
      disabled={waiting}
      onClick={() => {
        setWaiting(true)
        void send().finally(() => setTimeout(() => setWaiting(false), 30_000))
      }}
    >
      {waiting ? 'Envoyé' : 'Renvoyer'}
    </Button>
  )
}
