import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '@capi/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckIcon,
  CopyIcon,
  KeyRoundIcon,
  MinusIcon,
  PlusIcon,
  MailIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { FaceIdIcon } from '#/components/auth/FaceIdIcon'
import { ReauthSheet } from '#/components/auth/ReauthSheet'
import { PasskeySheet } from '#/components/passkeys/PasskeySheet'
import { ApiRequestError } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import {
  confirmTotp,
  groupSecret,
  regenerateRecoveryCodes,
  removeTotp,
  secondFactorKeys,
  secondFactorQuery,
  setupTotp,
} from './queries'

type Action = 'add-app' | 'remove-app' | 'new-codes'

const REAUTH: Record<
  Action,
  { purpose: string; continueLabel: string; continueDescription: string }
> = {
  'add-app': {
    purpose: 'ajouter une app d’authentification',
    continueLabel: 'Ajouter l’app',
    continueDescription: 'Vous pouvez maintenant ajouter l’app.',
  },
  'remove-app': {
    purpose: 'retirer l’app d’authentification',
    continueLabel: 'Retirer l’app',
    continueDescription: 'Les codes viendront ensuite par email.',
  },
  'new-codes': {
    purpose: 'faire de nouveaux codes de récupération',
    continueLabel: 'Nouveaux codes',
    continueDescription: 'Les anciens cesseront de marcher.',
  },
}

/**
 * Réglages › Sécurité, « Après le mot de passe » (#566): the ways through
 * the second step, one row each with its coloured disc (the sign-in's
 * « B · Pastilles »): the email (always), the authenticator app, Face ID
 * (the passkeys, below) and the recovery codes. Adding or removing the app
 * and new recovery codes need a fresh sign-in (`ReauthSheet`).
 */
export function SecondStepCard({ email }: { email: string }) {
  const queryClient = useQueryClient()
  const status = useQuery(secondFactorQuery)
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(
    null,
  )
  const [codes, setCodes] = useState<string[] | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [reauth, setReauth] = useState<Action | null>(null)
  const [lastAction, setLastAction] = useState<Action>('add-app')
  const [pending, setPending] = useState<Action | null>(null)

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: secondFactorKeys.all })

  async function run(action: Action) {
    setPending(action)
    try {
      if (action === 'add-app') setSetup(await setupTotp())
      else if (action === 'remove-app') {
        await removeTotp()
        toast.success('Authentificateur retiré')
        await refresh()
      } else {
        setCodes((await regenerateRecoveryCodes()).recoveryCodes)
        await refresh()
      }
    } catch (error) {
      if (needsReauth(error)) {
        setLastAction(action)
        setReauth(action)
      } else toast.error(errorMessage(error))
    } finally {
      setPending(null)
    }
  }

  const data = status.data
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheckIcon className="text-muted-foreground size-4" />
          Après le mot de passe
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-1" aria-label="Deuxième étape">
          <Way
            icon={<MailIcon className="size-5" />}
            colour="var(--chart-1)"
            label="Email"
            state={{ kind: 'on', label: 'Toujours actif' }}
          />
          <Way
            icon={<SmartphoneIcon className="size-5" />}
            colour="var(--chart-7)"
            label="Authentificateur"
            state={
              data?.totp
                ? { kind: 'on', label: 'Actif, retirer' }
                : { kind: 'add', label: 'Ajouter' }
            }
            loading={pending === 'add-app' || pending === 'remove-app'}
            onClick={() =>
              data?.totp ? setConfirmRemove(true) : void run('add-app')
            }
          />
          <Way
            icon={<FaceIdIcon className="size-5" />}
            colour="var(--primary)"
            label="Face ID"
            state={
              (data?.passkeys ?? 0) > 0
                ? { kind: 'on', label: 'Actif' }
                : { kind: 'none', label: 'Aucune clé' }
            }
          />
          <Way
            icon={<KeyRoundIcon className="size-5" />}
            colour="var(--chart-4)"
            label="Récupération"
            state={
              data && data.recoveryCodesLeft > 0
                ? {
                    kind: 'count',
                    count: data.recoveryCodesLeft,
                    label: `${data.recoveryCodesLeft} codes restants, en refaire`,
                  }
                : { kind: 'add', label: 'Créer les codes' }
            }
            loading={pending === 'new-codes'}
            onClick={() => void run('new-codes')}
          />
        </ul>
      </CardContent>

      <TotpSheet
        setup={setup}
        onClose={() => setSetup(null)}
        onConfirmed={async (recoveryCodes) => {
          setSetup(null)
          toast.success('Authentificateur ajouté')
          if (recoveryCodes) setCodes(recoveryCodes)
          await refresh()
        }}
      />
      <RecoveryCodesSheet codes={codes} onClose={() => setCodes(null)} />
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title="Retirer l’authentificateur ?"
        description="Les codes viendront par email."
        confirmLabel="Retirer"
        variant="danger"
        onConfirm={() => {
          setConfirmRemove(false)
          void run('remove-app')
        }}
      />
      <ReauthSheet
        open={reauth !== null}
        onOpenChange={(open) => {
          if (!open) setReauth(null)
        }}
        email={email}
        {...REAUTH[reauth ?? lastAction]}
        continueVariant={lastAction === 'remove-app' ? 'danger' : 'primary'}
        onContinue={() => {
          setReauth(null)
          void run(lastAction)
        }}
      />
    </Card>
  )
}

type WayState =
  | { kind: 'on' | 'add' | 'none'; label: string }
  | { kind: 'count'; count: number; label: string }

/**
 * One way through: its disc, its name, its state as a small disc (a tick,
 * a « + » to add, a count, a dash); a tap when it acts. No words on the
 * right, so every name stays on one line on the phone.
 */
function Way({
  icon,
  colour,
  label,
  state,
  loading,
  onClick,
}: {
  icon: ReactNode
  colour: string
  label: string
  state: WayState
  loading?: boolean
  onClick?: () => void
}) {
  const body = (
    <>
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full text-white"
        style={{ background: colour }}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {label}
      </span>
      <StateDisc state={state} loading={loading} />
    </>
  )
  return (
    <li>
      {onClick ? (
        <button
          type="button"
          disabled={loading}
          onClick={onClick}
          className="hover:bg-muted focus-visible:ring-ring/50 rounded-control flex min-h-12 w-full items-center gap-2.5 px-1 text-left outline-none focus-visible:ring-[3px]"
        >
          {body}
        </button>
      ) : (
        <div className="flex min-h-12 items-center gap-2.5 px-1">{body}</div>
      )}
    </li>
  )
}

/**
 * Adding the app: on the phone « Ouvrir l’app d’authentification » (the `otpauth://`
 * link: the iPhone's Passwords app, Google Authenticator…), on a computer
 * the key to type in, then the app's first code.
 */
function TotpSheet({
  setup,
  onClose,
  onConfirmed,
}: {
  setup: { secret: string; uri: string } | null
  onClose: () => void
  onConfirmed: (recoveryCodes: string[] | null) => Promise<void>
}) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit(value: string) {
    setError(null)
    setPending(true)
    try {
      const { recoveryCodes } = await confirmTotp(value)
      setCode('')
      await onConfirmed(recoveryCodes)
    } catch (failure) {
      setError(
        failure instanceof ApiRequestError && failure.status === 400
          ? 'Code incorrect'
          : errorMessage(failure),
      )
      setCode('')
    } finally {
      setPending(false)
    }
  }

  return (
    <PasskeySheet
      open={setup !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Authentificateur"
      description="Ajoutez Capi à l’app, puis tapez son code."
    >
      {setup && (
        <>
          <Button asChild size="lg" fullWidth>
            <a href={setup.uri}>
              <SmartphoneIcon />
              Ouvrir l’app d’authentification
            </a>
          </Button>
          <div className="space-y-1 text-center">
            <p className="text-muted-foreground text-sm">ou la clé à taper</p>
            <button
              type="button"
              className="font-mono text-sm tracking-wider break-all"
              onClick={() =>
                void navigator.clipboard
                  .writeText(setup.secret)
                  .then(() => toast.success('Clé copiée'))
              }
            >
              {groupSecret(setup.secret)}{' '}
              <CopyIcon aria-hidden className="inline size-3.5" />
            </button>
          </div>
          <div className="flex justify-center">
            <InputOTP
              maxLength={6}
              value={code}
              onChange={setCode}
              onComplete={(value: string) => void submit(value)}
              disabled={pending}
              inputMode="numeric"
              pattern="^[0-9]*$"
              autoComplete="one-time-code"
              aria-label="Code de l’app"
            >
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((index) => (
                  <InputOTPSlot key={index} index={index} />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </>
      )}
    </PasskeySheet>
  )
}

/** The ten recovery codes, shown once: copy them, then « C’est noté ». */
function RecoveryCodesSheet({
  codes,
  onClose,
}: {
  codes: string[] | null
  onClose: () => void
}) {
  return (
    <PasskeySheet
      open={codes !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Codes de récupération"
      description="Chacun sert une fois. Ils ne seront plus affichés."
    >
      {codes && (
        <>
          <ol
            aria-label="Codes de récupération"
            className="bg-muted/60 rounded-control grid grid-cols-2 gap-x-4 gap-y-2 p-4 font-mono text-base tabular-nums"
          >
            {codes.map((code) => (
              <li key={code} className="text-center">
                {code}
              </li>
            ))}
          </ol>
          <Button
            type="button"
            size="lg"
            fullWidth
            onClick={() =>
              void navigator.clipboard
                .writeText(codes.join('\n'))
                .then(() => toast.success('Codes copiés'))
            }
          >
            <CopyIcon />
            Copier les codes
          </Button>
          <Button
            type="button"
            variant="primary"
            ghost
            size="lg"
            fullWidth
            onClick={onClose}
          >
            C’est noté
          </Button>
        </>
      )}
    </PasskeySheet>
  )
}

function errorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null)
    return 'Connexion impossible. Vérifiez votre réseau et réessayez.'
  if (error.status === 401) return 'Votre session a expiré. Reconnectez-vous.'
  if (error.status === 429) return 'Trop d’essais. Réessayez dans un instant.'
  return 'Une erreur est survenue. Réessayez.'
}

function StateDisc({ state, loading }: { state: WayState; loading?: boolean }) {
  const base =
    'grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums [&_svg]:size-4'
  if (loading)
    return (
      <span className={`${base} text-muted-foreground`} aria-label="…">
        …
      </span>
    )
  switch (state.kind) {
    case 'on':
      return (
        <span
          role="img"
          aria-label={state.label}
          className={`${base} bg-emerald-500/15 text-emerald-600 dark:text-emerald-400`}
        >
          <CheckIcon aria-hidden />
        </span>
      )
    case 'add':
      return (
        <span
          role="img"
          aria-label={state.label}
          className={`${base} bg-primary text-primary-foreground`}
        >
          <PlusIcon aria-hidden />
        </span>
      )
    case 'count':
      return (
        <span
          role="img"
          aria-label={state.label}
          className={`${base} bg-emerald-500/15 text-emerald-700 dark:text-emerald-300`}
        >
          {state.count}
        </span>
      )
    case 'none':
      return (
        <span
          role="img"
          aria-label={state.label}
          className={`${base} bg-muted text-muted-foreground`}
        >
          <MinusIcon aria-hidden />
        </span>
      )
  }
}
