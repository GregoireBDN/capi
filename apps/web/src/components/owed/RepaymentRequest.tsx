import {
  Button,
  Card,
  CardContent,
  Sheet,
  SheetBar,
  SheetContent,
  cn,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BellIcon, CheckIcon, MailIcon, SendIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { ContactDto } from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import {
  askRepayment,
  owedErrorMessage,
  repaymentRequestQuery,
} from './queries'
import { DAY_MS } from '@capi/shared/durations'

/** « aujourd’hui », « hier », « il y a 3 j » (Paris days). */
export function askedWhen(at: string, now: Date = new Date()): string {
  const day = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(d)
  const days = Math.round(
    (Date.parse(day(now)) - Date.parse(day(new Date(at)))) / DAY_MS,
  )
  if (days <= 0) return 'aujourd’hui'
  if (days === 1) return 'hier'
  return `il y a ${days} j`
}

/**
 * « Demander » on a linked person's page (#580, the owner's « A · Sur la
 * personne »): under « Alex vous doit », a button opens a sheet listing what
 * they still owe, and « Envoyer » tells them (email or phone, as they chose;
 * never an amount). Then « Demandé aujourd’hui » until the next request is
 * allowed, 7 days later. Nothing for a contact that is not linked.
 */
export function RepaymentRequest({
  contact,
  className,
}: {
  contact: ContactDto
  className?: string
}) {
  const linked = contact.link?.state === 'linked'
  const status = useQuery({
    ...repaymentRequestQuery(contact.id),
    enabled: linked && contact.owedToMeCents > 0,
  })
  const [open, setOpen] = useState(false)
  if (!linked || !status.data) return null
  const { claims, lastRequestedAt, nextAllowedAt } = status.data
  if (nextAllowedAt && lastRequestedAt) {
    return (
      <p
        className={cn(
          'bg-success/15 text-success-foreground dark:text-success flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold',
          className,
        )}
      >
        <CheckIcon aria-hidden className="size-4" />
        Demandé {askedWhen(lastRequestedAt)}
      </p>
    )
  }
  if (claims.length === 0) return null
  return (
    <div className={className}>
      <Button
        className="w-full"
        iconStart={<BellIcon />}
        onClick={() => setOpen(true)}
      >
        Demander
      </Button>
      <RepaymentRequestSheet
        contact={contact}
        claims={claims}
        open={open}
        onOpenChange={setOpen}
      />
    </div>
  )
}

function RepaymentRequestSheet({
  contact,
  claims,
  open,
  onOpenChange,
}: {
  contact: ContactDto
  claims: {
    id: string
    title: string
    bookedOn: string
    remainingCents: number
  }[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const send = useMutation({
    mutationFn: () => askRepayment(contact.id),
    onSuccess: (status) => {
      queryClient.setQueryData(
        repaymentRequestQuery(contact.id).queryKey,
        status,
      )
      onOpenChange(false)
      toast.success(`Envoyé à ${contact.name}`)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <SheetBar title={`Demander à ${contact.name}`} />
        <FormSheetBody>
          <div className="space-y-4">
            <Card size="sm">
              <CardContent>
                <ul aria-label="Ce qu’il vous doit" className="space-y-1">
                  {claims.map((claim) => (
                    <li
                      key={claim.id}
                      className="flex min-h-11 items-center gap-3 py-1 text-sm"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {claim.title}
                        </span>
                        <span className="text-muted-foreground block text-xs">
                          {formatCalendarDate(claim.bookedOn)}
                        </span>
                      </span>
                      <span className="font-medium whitespace-nowrap tabular-nums">
                        {formatCents(claim.remainingCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <p className="text-muted-foreground flex items-center gap-2 px-1 text-sm">
              <MailIcon aria-hidden className="size-4 shrink-0" />
              {contact.name} reçoit un email
            </p>
            <Button
              className="w-full"
              iconStart={<SendIcon />}
              loading={send.isPending}
              onClick={() => send.mutate()}
            >
              Envoyer
            </Button>
          </div>
        </FormSheetBody>
      </SheetContent>
    </Sheet>
  )
}
