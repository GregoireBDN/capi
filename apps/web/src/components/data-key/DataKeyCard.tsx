import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Field,
  FieldError,
  FieldLabel,
  PasswordInput,
} from '@capi/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FingerprintIcon, KeyRoundIcon, LockKeyholeIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { protectDataWithPasskey } from '#/lib/passkeys'
import { ApiRequestError } from '#/lib/queries'
import { dataKeyKeys, dataKeyQuery, unlockDataKey } from './queries'
import { RecoveryKeySheet } from './RecoveryKeySheet'

const RECOVERY_BADGE = {
  confirmed: { label: 'Rangée', variant: 'success' },
  unconfirmed: { label: 'À ranger', variant: 'warning' },
  none: { label: 'Aucune', variant: 'warning' },
} as const

/**
 * Sécurité › « Clé de secours » (ADR 0011 B1, #745): whether the recovery
 * key is kept (and a new one), unlocking a session that could not open the
 * data key (a passkey without PRF), and letting this device's passkey open
 * it. Hidden until the user has a data key.
 */
export function DataKeyCard({ email }: { email: string }) {
  const id = useId()
  const queryClient = useQueryClient()
  const status = useQuery(dataKeyQuery)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<'unlock' | 'passkey' | null>(null)
  const data = status.data
  if (!data?.hasKey) return null

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })

  async function unlock() {
    setError(null)
    setPending('unlock')
    try {
      await unlockDataKey({ password })
      setPassword('')
      await refresh()
    } catch (failure) {
      setError(
        failure instanceof ApiRequestError && failure.status === 400
          ? 'Mot de passe incorrect.'
          : 'Non déverrouillée. Réessayez.',
      )
    } finally {
      setPending(null)
    }
  }

  async function protect() {
    setPending('passkey')
    const result = await protectDataWithPasskey()
    setPending(null)
    if (result.status === 'ok') {
      toast.success('Face ID ouvre aussi vos données')
      await refresh()
    } else if (result.status === 'unsupported') {
      toast.error('Ce navigateur ou cette passkey ne le permet pas.')
    } else if (result.status === 'error') {
      toast.error(result.message)
    }
  }

  const badge = RECOVERY_BADGE[data.recoveryKey]
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRoundIcon className="text-muted-foreground size-4" />
          Clé de secours
          <Badge variant={badge.variant}>{badge.label}</Badge>
        </CardTitle>
        <CardDescription>
          Mot de passe oublié ? Elle seule rouvre vos libellés et vos notes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {data.unlocked ? (
          <>
            <Button variant="secondary" onClick={() => setSheetOpen(true)}>
              {data.recoveryKey === 'none' ? 'Créer ma clé' : 'Nouvelle clé'}
            </Button>
            {data.passkeysTotal > data.passkeysProtected && (
              <div className="flex flex-wrap items-center gap-3">
                <FingerprintIcon className="text-muted-foreground size-4" />
                <span className="flex-1 text-sm">
                  Face ID ouvre vos données : {data.passkeysProtected}/
                  {data.passkeysTotal}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={pending === 'passkey'}
                  onClick={() => void protect()}
                >
                  Activer
                </Button>
              </div>
            )}
          </>
        ) : (
          <form
            noValidate
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void unlock()
            }}
          >
            <p className="flex items-center gap-2 text-sm">
              <LockKeyholeIcon className="text-muted-foreground size-4" />
              Verrouillées sur cet appareil
            </p>
            <input
              type="email"
              name="username"
              autoComplete="username"
              value={email}
              readOnly
              hidden
            />
            <Field data-invalid={!!error}>
              <FieldLabel htmlFor={`${id}-password`}>Mot de passe</FieldLabel>
              <PasswordInput
                id={`${id}-password`}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={!!error}
              />
              {error && <FieldError>{error}</FieldError>}
            </Field>
            <Button
              type="submit"
              loading={pending === 'unlock'}
              disabled={password.length === 0}
            >
              Déverrouiller
            </Button>
          </form>
        )}
      </CardContent>
      <RecoveryKeySheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        email={email}
      />
    </Card>
  )
}
