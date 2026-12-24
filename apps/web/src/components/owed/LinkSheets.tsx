import {
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, Link2Icon, MailIcon, UserIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { ContactDto, IncomingLinkDto } from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { ContactAvatar } from './ContactAvatar'
import { PeoplePicker } from './PeoplePicker'
import {
  acceptLink,
  afterOwedChanged,
  askLink,
  contactsQuery,
  declineLink,
  owedErrorMessage,
  unlinkContact,
} from './queries'
import { personRef } from '@capi/shared/shares'
import type { Person } from '@capi/shared/shares'

/**
 * « Sam a Capi ? » (#561): the email of the Capi user to link a contact to.
 * Nothing is shared before they accept; the answer never says whether the
 * email has an account.
 */
export function AskLinkSheet({
  contact,
  open,
  onOpenChange,
}: {
  contact: ContactDto
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const [email, setEmail] = useState('')
  const ask = useMutation({
    mutationFn: () => askLink(contact.id, email.trim()),
    onSuccess: async () => {
      onOpenChange(false)
      await afterOwedChanged(queryClient)
      toast.success(`Demande envoyée : ${contact.name} l’acceptera dans Capi`)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const valid = /^\S+@\S+\.\S+$/.test(email.trim())
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <SheetBar title={`${contact.name} a Capi ?`} />
        <FormSheetBody>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (valid) ask.mutate()
            }}
          >
            <div aria-hidden className="flex items-center gap-3">
              <ContactAvatar name={contact.name} />
              <Link2Icon className="text-muted-foreground size-4" />
              <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-full">
                <UserIcon className="size-4" />
              </span>
            </div>
            <Field>
              <FieldLabel htmlFor={`link-email-${contact.id}`}>
                Son adresse
              </FieldLabel>
              <Input
                id={`link-email-${contact.id}`}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <FieldDescription>
                Ce que vous notez pour {contact.name} apparaîtra chez lui, sans
                vos comptes ni vos libellés.
              </FieldDescription>
            </Field>
            <Button
              type="submit"
              className="w-full"
              iconStart={<Link2Icon />}
              disabled={!valid}
              loading={ask.isPending}
            >
              Relier
            </Button>
          </form>
        </FormSheetBody>
      </SheetContent>
    </Sheet>
  )
}

/** « Alex veut vous relier »: Non, or Accepter (then « Alex, c’est qui ? »). */
export function LinkRequestCard({ request }: { request: IncomingLinkDto }) {
  const queryClient = useQueryClient()
  const [accepting, setAccepting] = useState(false)
  const decline = useMutation({
    mutationFn: () => declineLink(request.id),
    onSuccess: async () => {
      await afterOwedChanged(queryClient)
      toast.success('Demande refusée')
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <Card size="sm" className="ring-primary/40 ring-2">
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <ContactAvatar name={request.fromName} linked />
          <p className="min-w-0 flex-1 break-normal">
            <span className="font-semibold">{request.fromName}</span>{' '}
            <span className="text-muted-foreground">veut vous relier</span>
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            iconStart={<XIcon />}
            loading={decline.isPending}
            onClick={() => decline.mutate()}
          >
            Non
          </Button>
          <Button
            type="button"
            iconStart={<CheckIcon />}
            onClick={() => setAccepting(true)}
          >
            Accepter
          </Button>
        </div>
      </CardContent>
      <AcceptLinkSheet
        request={request}
        open={accepting}
        onOpenChange={setAccepting}
      />
    </Card>
  )
}

/** The owner's own contact for the one who asked: one he has, or a new one. */
function AcceptLinkSheet({
  request,
  open,
  onOpenChange,
}: {
  request: IncomingLinkDto
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const contacts = useQuery({ ...contactsQuery(), enabled: open })
  const firstName = request.fromName.split(' ')[0] ?? request.fromName
  const [person, setPerson] = useState<Person | null>(null)
  // Contacts already linked can't take a second link.
  const free = (contacts.data ?? []).filter((contact) => contact.link === null)
  const accept = useMutation({
    mutationFn: (chosen: Person) => acceptLink(request.id, personRef(chosen)),
    onSuccess: async () => {
      onOpenChange(false)
      await afterOwedChanged(queryClient)
      toast.success(`Relié à ${request.fromName}`)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <SheetBar title={`${firstName}, c’est qui ?`} />
        <FormSheetBody>
          <PeoplePicker
            single
            label={`${firstName}, c’est qui ?`}
            contacts={free}
            chosen={person ? [person] : []}
            onPick={setPerson}
          />
          <Button
            type="button"
            className="w-full"
            iconStart={<Link2Icon />}
            disabled={person === null}
            loading={accept.isPending}
            onClick={() => person && accept.mutate(person)}
          >
            Relier
          </Button>
        </FormSheetBody>
      </SheetContent>
    </Sheet>
  )
}

/**
 * A person's link on their page (#561): « Relié », or the request waiting,
 * with « Délier » / « Annuler ».
 */
export function LinkStatus({ contact }: { contact: ContactDto }) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const unlink = useMutation({
    mutationFn: () => unlinkContact(contact.id),
    onSuccess: async () => {
      setConfirming(false)
      await afterOwedChanged(queryClient)
      toast.success(
        contact.link?.state === 'linked' ? 'Délié' : 'Demande annulée',
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const link = contact.link
  if (!link) return null
  const linked = link.state === 'linked'
  return (
    <div className="flex min-h-11 items-center gap-3 px-1">
      <ContactAvatar name={contact.name} linked={linked} />
      <p className="text-muted-foreground min-w-0 flex-1 text-sm break-normal">
        {linked ? (
          <>Relié{link.userName ? ` à ${link.userName}` : ''}</>
        ) : (
          <span className="inline-flex items-center gap-1">
            <MailIcon aria-hidden className="size-3.5" />
            En attente de {link.email}
          </span>
        )}
      </p>
      <Button
        type="button"
        size="sm"
        ghost
        variant="secondary"
        onClick={() => (linked ? setConfirming(true) : unlink.mutate())}
        loading={!linked && unlink.isPending}
      >
        {linked ? 'Délier' : 'Annuler'}
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Délier ${contact.name} ?`}
        description="Vous ne verrez plus ce que l’autre note, ni lui ce que vous notez. Chacun garde son historique."
        confirmLabel="Délier"
        variant="danger"
        loading={unlink.isPending}
        onConfirm={() => unlink.mutate()}
      />
    </div>
  )
}
