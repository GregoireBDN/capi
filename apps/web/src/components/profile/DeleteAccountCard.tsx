import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
} from '@capi/ui'
import { ArchiveIcon, Trash2Icon, TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { profileControllerRemove } from '#/api'
import { ReauthSheet } from '#/components/auth/ReauthSheet'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import { BACKUP_RETENTION_MONTHS } from '#/components/privacy/privacy-facts'

/** What goes with the account (#547): every row the user owns. */
const DELETED =
  'Comptes, opérations, budgets, enveloppes, placements, dépenses partagées, passkeys et jetons d’accès.'
const BACKUPS = `Les sauvegardes du serveur en gardent une copie jusqu’à ${BACKUP_RETENTION_MONTHS} mois, puis elle disparaît.`
/** 409: the last admin stays while other users have an account. */
const LAST_ADMIN =
  'Vous êtes l’administrateur : d’autres personnes ont un compte ici, vous ne pouvez pas partir avant elles.'

/**
 * Profile danger zone: deletes the account and all its data. The API wants a
 * fresh session for it; when the last sign-in is too old, `ReauthSheet` asks
 * for the password or a passkey, then a last press deletes.
 */
export function DeleteAccountCard({
  email,
  onDeleted,
}: {
  email: string
  /** Signs out and leaves the page once the account is gone. */
  onDeleted: () => Promise<void>
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reauthOpen, setReauthOpen] = useState(false)

  async function deleteAccount() {
    setDeleting(true)
    try {
      await unwrap(profileControllerRemove({ throwOnError: false }))
    } catch (error) {
      setDeleting(false)
      if (needsReauth(error)) {
        setConfirmOpen(false)
        setReauthOpen(true)
      } else if (error instanceof ApiRequestError && error.status === 409) {
        setConfirmOpen(false)
        toast.error(LAST_ADMIN)
      } else {
        toast.error('Impossible de supprimer le compte')
      }
      return
    }
    await onDeleted()
  }

  return (
    <Card className="bg-[color-mix(in_oklch,var(--destructive)_4%,var(--card))]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-destructive">
          <TriangleAlertIcon className="size-4" />
          Supprimer le compte
        </CardTitle>
        <CardDescription>
          Définitif : tout ce que vous avez saisi ou importé est effacé.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-2 text-sm text-muted-foreground">
          <li className="flex gap-2">
            <Trash2Icon className="mt-0.5 size-4 shrink-0 text-destructive" />
            {DELETED}
          </li>
          <li className="flex gap-2">
            <ArchiveIcon className="mt-0.5 size-4 shrink-0" />
            {BACKUPS}
          </li>
        </ul>
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          onConfirm={deleteAccount}
          title="Supprimer votre compte ?"
          description={`Tout est effacé, sans retour possible. ${BACKUPS}`}
          confirmLabel="Supprimer définitivement"
          variant="danger"
          loading={deleting}
          trigger={
            <Button variant="danger" outline className="w-full">
              Supprimer mon compte
            </Button>
          }
        />
        <ReauthSheet
          open={reauthOpen}
          onOpenChange={setReauthOpen}
          email={email}
          purpose="supprimer votre compte"
          continueLabel="Supprimer définitivement"
          continueDescription="Dernière étape : toutes vos données seront définitivement supprimées."
          continueVariant="danger"
          onContinue={() => {
            setReauthOpen(false)
            void deleteAccount()
          }}
        />
      </CardContent>
    </Card>
  )
}
