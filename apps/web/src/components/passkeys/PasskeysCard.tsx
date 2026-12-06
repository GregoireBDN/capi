import {
  Button,
  ConfirmDialog,
  Field,
  FieldError,
  FieldLabel,
  Input,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CloudIcon, PlusIcon, XIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from 'sonner'
import type { PasskeyDto } from '#/api/types.gen'
import { FaceIdIcon } from '#/components/auth/FaceIdIcon'
import { ReauthSheet } from '#/components/auth/ReauthSheet'
import { DataKeyPasskeys } from '#/components/data-key/DataKeyPasskeys'
import {
  addPasskey,
  defaultPasskeyName,
  passkeysSupported,
} from '#/lib/passkeys'
import { needsReauth } from '#/lib/reauth'
import { PasskeySheet } from './PasskeySheet'
import {
  passkeyErrorMessage,
  passkeyKeys,
  passkeysQuery,
  renamePasskey,
  revokePasskey,
} from './queries'

const NAME_MAX = 100

/**
 * One passkey on one line: its name (a tap renames it), a cloud when it is
 * synced to the user's other devices, a ✕ to revoke it.
 */
function PasskeyRow({
  passkey,
  onRename,
  onRevoke,
}: {
  passkey: PasskeyDto
  onRename: () => void
  onRevoke: () => void
}) {
  return (
    <li className="flex min-h-12 items-center gap-2.5 px-1">
      <span
        aria-hidden
        className="bg-primary grid size-9 shrink-0 place-items-center rounded-full text-white [&_svg]:size-5"
      >
        <FaceIdIcon />
      </span>
      <button
        type="button"
        aria-label={`Renommer ${passkey.name}`}
        onClick={onRename}
        className="focus-visible:ring-ring/50 flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-md text-left text-sm font-medium outline-none focus-visible:ring-[3px]"
      >
        <span className="truncate">{passkey.name}</span>
        {passkey.backedUp && (
          <CloudIcon
            role="img"
            aria-label="Synchronisée"
            className="text-muted-foreground size-4 shrink-0"
          />
        )}
      </button>
      <button
        type="button"
        aria-label={`Révoquer ${passkey.name}`}
        onClick={onRevoke}
        className="touch-hitbox bg-muted text-muted-foreground hover:bg-destructive/12 hover:text-destructive focus-visible:ring-ring/50 relative grid size-7 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] [&_svg]:size-4"
      >
        <XIcon aria-hidden />
      </button>
    </li>
  )
}

function RenameSheet({
  passkey,
  onClose,
}: {
  passkey: PasskeyDto | null
  onClose: () => void
}) {
  const id = useId()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!passkey) return
    setName(passkey.name)
    setSubmitted(false)
  }, [passkey])

  const rename = useMutation({
    mutationFn: () => renamePasskey(passkey!.id, name.trim()),
    onSuccess: async () => {
      toast.success('Passkey renommée')
      onClose()
      await queryClient.invalidateQueries({ queryKey: passkeyKeys.all })
    },
    onError: (error) => toast.error(passkeyErrorMessage(error)),
  })

  const nameError =
    name.trim() === '' ? 'Donnez un nom à la passkey.' : undefined

  return (
    <PasskeySheet
      open={passkey !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Renommer la passkey"
      description="Un nom pour la reconnaître, par exemple l’appareil qui l’a créée."
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          setSubmitted(true)
          if (!nameError) rename.mutate()
        }}
      >
        <Field data-invalid={submitted && !!nameError}>
          <FieldLabel htmlFor={`${id}-name`}>Nom</FieldLabel>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            aria-invalid={submitted && !!nameError}
            onChange={(event) => setName(event.target.value)}
          />
          {submitted && nameError && <FieldError>{nameError}</FieldError>}
        </Field>
        <Button type="submit" className="w-full" loading={rename.isPending}>
          Enregistrer
        </Button>
      </form>
    </PasskeySheet>
  )
}

/** What waits for the owner to sign in again. */
type PendingAction = { kind: 'add' } | { kind: 'revoke'; passkey: PasskeyDto }

/**
 * Sécurité › « Face ID » sheet: the owner's passkeys (add, rename, revoke),
 * one line each, and whether they also open the user's data. Adding and
 * revoking need a fresh session; when the last sign-in is too old,
 * `ReauthSheet` asks for the password or a passkey first, then the action
 * resumes.
 */
export function PasskeysCard({ email }: { email: string }) {
  const queryClient = useQueryClient()
  const passkeys = useQuery(passkeysQuery)
  const [supported, setSupported] = useState(false)
  const [adding, setAdding] = useState(false)
  // Kept after closing so the sheet's text doesn't change while it animates out.
  const [reauth, setReauth] = useState<PendingAction>({ kind: 'add' })
  const [reauthOpen, setReauthOpen] = useState(false)

  function askReauth(action: PendingAction) {
    setReauth(action)
    setReauthOpen(true)
  }
  const [toRename, setToRename] = useState<PasskeyDto | null>(null)
  const [toRevoke, setToRevoke] = useState<PasskeyDto | null>(null)

  // WebAuthn is only known in the browser (not during SSR).
  useEffect(() => setSupported(passkeysSupported()), [])

  async function add() {
    setAdding(true)
    const result = await addPasskey(defaultPasskeyName())
    setAdding(false)
    if (result.status === 'ok') {
      toast.success(`Passkey ${result.data.name} ajoutée`)
      await queryClient.invalidateQueries({ queryKey: passkeyKeys.all })
    } else if (result.status === 'reauth') {
      askReauth({ kind: 'add' })
    } else if (result.status === 'error') {
      toast.error(result.message)
    }
  }

  const revoke = useMutation({
    mutationFn: (passkey: PasskeyDto) => revokePasskey(passkey.id),
    onSuccess: async (_data, passkey) => {
      toast.success(`Passkey ${passkey.name} révoquée`)
      setToRevoke(null)
      await queryClient.invalidateQueries({ queryKey: passkeyKeys.all })
    },
    onError: (error, passkey) => {
      if (needsReauth(error)) {
        setToRevoke(null)
        askReauth({ kind: 'revoke', passkey })
      } else {
        toast.error(passkeyErrorMessage(error))
      }
    },
  })

  const list = passkeys.data ?? []
  return (
    <div className="space-y-4">
      {passkeys.isPending ? (
        <p className="text-muted-foreground text-sm">Chargement…</p>
      ) : passkeys.isError ? (
        <p className="text-destructive text-sm">
          {passkeyErrorMessage(passkeys.error)}
        </p>
      ) : list.length === 0 ? (
        <p className="text-muted-foreground text-sm">Aucune passkey.</p>
      ) : (
        <ul className="space-y-1" aria-label="Passkeys">
          {list.map((passkey) => (
            <PasskeyRow
              key={passkey.id}
              passkey={passkey}
              onRename={() => setToRename(passkey)}
              onRevoke={() => setToRevoke(passkey)}
            />
          ))}
        </ul>
      )}

      {supported ? (
        <Button
          type="button"
          variant="secondary"
          outline
          className="w-full"
          loading={adding}
          onClick={() => void add()}
        >
          <PlusIcon />
          Ajouter une passkey
        </Button>
      ) : (
        <p className="text-muted-foreground text-sm">
          Ce navigateur ne permet pas d’ajouter une passkey.
        </p>
      )}
      <DataKeyPasskeys />

      <ReauthSheet
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        email={email}
        {...(reauth.kind === 'revoke'
          ? {
              purpose: 'révoquer une passkey',
              continueLabel: 'Révoquer la passkey',
              continueDescription: `Vous pouvez maintenant révoquer la passkey ${reauth.passkey.name}.`,
              continueVariant: 'danger' as const,
            }
          : {
              purpose: 'ajouter une passkey',
              continueLabel: 'Ajouter la passkey',
              continueDescription:
                'Vous pouvez maintenant créer la passkey sur cet appareil.',
            })}
        onContinue={() => {
          setReauthOpen(false)
          if (reauth.kind === 'revoke') revoke.mutate(reauth.passkey)
          else void add()
        }}
      />
      <RenameSheet passkey={toRename} onClose={() => setToRename(null)} />
      <ConfirmDialog
        open={toRevoke !== null}
        onOpenChange={(open) => {
          if (!open) setToRevoke(null)
        }}
        title={`Révoquer la passkey ${toRevoke?.name ?? ''} ?`}
        description="Elle ne pourra plus vous connecter. Supprimez-la aussi de l’app Mots de passe de l’appareil. Votre mot de passe reste utilisable."
        confirmLabel="Révoquer"
        variant="danger"
        loading={revoke.isPending}
        onConfirm={() => {
          if (toRevoke) revoke.mutate(toRevoke)
        }}
      />
    </div>
  )
}
