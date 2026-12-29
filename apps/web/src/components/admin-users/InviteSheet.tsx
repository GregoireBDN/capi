import { zodResolver } from '@hookform/resolvers/zod'
import {
  Button,
  Field,
  FieldError,
  FieldLabel,
  Input,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQueryClient } from '@tanstack/react-query'
import {
  LinkIcon,
  MailCheckIcon,
  MailWarningIcon,
  SendIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from '#/lib/toast'
import { z } from 'zod'
import type { IssuedInvitationDto } from '#/api/types.gen'
import {
  createInvitation,
  invitationErrorMessage,
  invitationKeys,
} from '#/components/invitations'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_FORM,
  FORM_SHEET_SCREEN,
  FormSheetBody,
} from '#/components/sheets'
import { InvitationLink } from './InvitationLink'
import { adminUsersKeys } from './queries'

const inviteSchema = z.object({
  name: z.string().trim().min(1, 'Prénom requis').max(255),
  email: z.union([z.literal(''), z.email('Email invalide')]),
})
type InviteValues = z.infer<typeof inviteSchema>

/**
 * « Inviter » (#546, in the users page since #560). A first name is enough
 * (#1693): it makes a link to share by any message, shown once. With an
 * email, the invitation is sent to them instead and its link never comes
 * here (the owner's rule of 2026-11-30); then what happened to the email.
 */
export function InviteSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const [issued, setIssued] = useState<IssuedInvitationDto | null>(null)
  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { name: '', email: '' },
  })

  useEffect(() => {
    if (open) {
      setIssued(null)
      form.reset()
    }
  }, [open, form])

  async function onSubmit({ name, email }: InviteValues) {
    try {
      setIssued(
        await createInvitation({
          name,
          email: email === '' ? undefined : email,
        }),
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: invitationKeys.all }),
        queryClient.invalidateQueries({ queryKey: adminUsersKeys.all }),
      ])
    } catch (error) {
      toast.error(invitationErrorMessage(error))
    }
  }

  const errors = form.formState.errors
  const byEmail = useWatch({ control: form.control, name: 'email' }) !== ''
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={cn(isMobile ? FORM_SHEET_SCREEN : 'gap-0')}
      >
        <form
          method="post"
          noValidate
          onSubmit={form.handleSubmit(onSubmit)}
          className={FORM_SHEET_FORM}
        >
          <EditorHeader title="Inviter" />
          <FormSheetBody>
            {issued?.link ? (
              <InvitationLink
                name={issued.invitation.name}
                link={issued.link}
              />
            ) : issued ? (
              <SentNotice issued={issued} />
            ) : (
              <>
                <Field data-invalid={!!errors.name}>
                  <FieldLabel htmlFor="invite-name">Prénom</FieldLabel>
                  <Input
                    id="invite-name"
                    autoComplete="off"
                    aria-invalid={!!errors.name}
                    {...form.register('name')}
                  />
                  {errors.name && (
                    <FieldError>{errors.name.message}</FieldError>
                  )}
                </Field>
                <Field data-invalid={!!errors.email}>
                  <FieldLabel htmlFor="invite-email">
                    Email (facultatif)
                  </FieldLabel>
                  <Input
                    id="invite-email"
                    type="email"
                    autoComplete="off"
                    inputMode="email"
                    aria-invalid={!!errors.email}
                    {...form.register('email')}
                  />
                  {errors.email && (
                    <FieldError>{errors.email.message}</FieldError>
                  )}
                </Field>
                <Button
                  type="submit"
                  size="lg"
                  fullWidth
                  loading={form.formState.isSubmitting}
                  iconStart={byEmail ? <SendIcon /> : <LinkIcon />}
                >
                  {byEmail ? 'Envoyer l’invitation' : 'Créer son lien'}
                </Button>
              </>
            )}
          </FormSheetBody>
        </form>
      </SheetContent>
    </Sheet>
  )
}

/** What happened to the email; its link never reaches this page. */
function SentNotice({ issued }: { issued: IssuedInvitationDto }) {
  const { name, email } = issued.invitation
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3 py-4 text-center"
    >
      <span
        aria-hidden
        className={cn(
          'grid size-14 place-items-center rounded-full [&_svg]:size-7',
          issued.emailed
            ? 'bg-primary/10 text-primary'
            : 'bg-warning/15 text-warning',
        )}
      >
        {issued.emailed ? <MailCheckIcon /> : <MailWarningIcon />}
      </span>
      {issued.emailed ? (
        <p>
          Envoyée à <strong className="font-semibold">{name}</strong>
          <span className="text-muted-foreground block text-sm break-all">
            {email} · 7 jours, une fois
          </span>
        </p>
      ) : (
        <p>
          L’email pour <strong className="font-semibold">{name}</strong> n’est
          pas parti.
          <span className="text-muted-foreground block text-sm">
            Pas d’envoi d’emails ici : « Renvoyer » quand il marchera.
          </span>
        </p>
      )}
    </div>
  )
}
