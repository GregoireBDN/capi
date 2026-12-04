import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  MailCheckIcon,
  MailWarningIcon,
  RefreshCwIcon,
  UserPlusIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button, Field, FieldError, FieldLabel, Input, Spinner } from '@capi/ui'
import type { InvitationDto, IssuedInvitationDto } from '#/api/types.gen'
import { SettingsGroup } from '#/components/settings/SettingsList'
import {
  cancelInvitation,
  createInvitation,
  invitationErrorMessage,
  invitationKeys,
  invitationsQuery,
  resendInvitation,
} from './queries'

const inviteSchema = z.object({
  name: z.string().trim().min(1, 'Nom requis').max(255),
  email: z.email('Email invalide'),
})
type InviteValues = z.infer<typeof inviteSchema>

const expiryFormat = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Paris',
})

/**
 * Réglages › Amis (#546, admin only): invite someone by name and email; the
 * link goes to them by email only, never shown here, so the admin can't open
 * their sign-up page (owner's rule, 2026-11-30). The pending invitations
 * with « Renvoyer » (a new email, the old link stops working) and
 * « Annuler ». The full users page comes with #560.
 */
export function FriendsSettings() {
  const queryClient = useQueryClient()
  const invitations = useQuery(invitationsQuery)
  const [issued, setIssued] = useState<IssuedInvitationDto | null>(null)

  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { name: '', email: '' },
  })

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: invitationKeys.all })

  async function onSubmit(values: InviteValues) {
    try {
      setIssued(await createInvitation(values))
      form.reset()
      await refresh()
    } catch (error) {
      toast.error(invitationErrorMessage(error))
    }
  }

  const resend = useMutation({
    mutationFn: resendInvitation,
    onSuccess: async (result) => {
      setIssued(result)
      await refresh()
    },
    onError: (error) => toast.error(invitationErrorMessage(error)),
  })

  const cancel = useMutation({
    mutationFn: cancelInvitation,
    onSuccess: async () => {
      setIssued(null)
      toast.success('Invitation annulée')
      await refresh()
    },
    onError: (error) => toast.error(invitationErrorMessage(error)),
  })

  return (
    <div className="space-y-5">
      <form
        method="post"
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="glass-card rounded-card space-y-3 p-4"
      >
        <Field data-invalid={!!form.formState.errors.name}>
          <FieldLabel htmlFor="invite-name">Nom</FieldLabel>
          <Input
            id="invite-name"
            autoComplete="off"
            aria-invalid={!!form.formState.errors.name}
            {...form.register('name')}
          />
          {form.formState.errors.name && (
            <FieldError>{form.formState.errors.name.message}</FieldError>
          )}
        </Field>
        <Field data-invalid={!!form.formState.errors.email}>
          <FieldLabel htmlFor="invite-email">Email</FieldLabel>
          <Input
            id="invite-email"
            type="email"
            autoComplete="off"
            inputMode="email"
            aria-invalid={!!form.formState.errors.email}
            {...form.register('email')}
          />
          {form.formState.errors.email && (
            <FieldError>{form.formState.errors.email.message}</FieldError>
          )}
        </Field>
        <Button
          type="submit"
          size="lg"
          fullWidth
          loading={form.formState.isSubmitting}
          iconStart={<UserPlusIcon />}
        >
          Envoyer l’invitation
        </Button>
      </form>

      {issued && <SentNotice issued={issued} />}

      {invitations.isPending ? (
        <div className="flex justify-center py-2">
          <Spinner />
        </div>
      ) : invitations.data && invitations.data.length > 0 ? (
        <SettingsGroup label="Invitations en attente">
          {invitations.data.map((invitation) => (
            <PendingRow
              key={invitation.id}
              invitation={invitation}
              busy={
                (resend.isPending && resend.variables === invitation.id) ||
                (cancel.isPending && cancel.variables === invitation.id)
              }
              onResend={() => resend.mutate(invitation.id)}
              onCancel={() => cancel.mutate(invitation.id)}
            />
          ))}
        </SettingsGroup>
      ) : null}
    </div>
  )
}

function PendingRow({
  invitation,
  busy,
  onResend,
  onCancel,
}: {
  invitation: InvitationDto
  busy: boolean
  onResend: () => void
  onCancel: () => void
}) {
  const expired = invitation.state === 'expired'
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
      <div className="min-w-[7rem] flex-1">
        <p className="font-medium break-normal">{invitation.name}</p>
        <p className="text-muted-foreground text-xs">
          {expired
            ? 'Lien expiré'
            : `Invité · jusqu’au ${expiryFormat.format(new Date(invitation.expiresAt))}`}
        </p>
      </div>
      <div className="ml-auto flex items-center gap-1">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          ghost
          disabled={busy}
          iconStart={<RefreshCwIcon />}
          aria-label={`Renvoyer l’invitation à ${invitation.name}`}
          onClick={onResend}
        >
          Renvoyer
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          ghost
          disabled={busy}
          aria-label={`Annuler l’invitation de ${invitation.name}`}
          onClick={onCancel}
        >
          <XIcon />
        </Button>
      </div>
    </li>
  )
}

/** What happened to the email; the link itself never reaches this page. */
function SentNotice({ issued }: { issued: IssuedInvitationDto }) {
  const { name, email } = issued.invitation
  return (
    <div
      role="status"
      className="glass-card rounded-card flex items-start gap-3 p-4 text-sm"
    >
      <span
        aria-hidden
        className={
          issued.emailed
            ? 'bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-5'
            : 'bg-warning/15 text-warning grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-5'
        }
      >
        {issued.emailed ? <MailCheckIcon /> : <MailWarningIcon />}
      </span>
      {issued.emailed ? (
        <p>
          Invitation envoyée à <strong className="font-semibold">{name}</strong>{' '}
          <span className="text-muted-foreground break-all">({email})</span>.
          <span className="text-muted-foreground block">
            Le lien est valable 7 jours, une seule fois.
          </span>
        </p>
      ) : (
        <p>
          L’email pour <strong className="font-semibold">{name}</strong> n’est
          pas parti.
          <span className="text-muted-foreground block">
            Ce serveur n’envoie pas d’emails pour l’instant. L’invitation attend
            : « Renvoyer » quand l’envoi marchera.
          </span>
        </p>
      )}
    </div>
  )
}
