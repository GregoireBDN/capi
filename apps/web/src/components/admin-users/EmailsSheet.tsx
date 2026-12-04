import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Spinner,
  useIsMobile,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleSlashIcon,
  MailIcon,
  SendIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect } from 'react'
import { emailAdminControllerSendTest } from '#/api'
import type { EmailTestResultDto } from '#/api/types.gen'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { emailStatusQuery } from './queries'
import { smtpErrorLabel } from './smtp-error'

/**
 * The emails' sheet (#677, in the users page since #560): who Capi's emails
 * come from, whether SMTP is set up, and one button that sends a test email
 * to the admin's own address and says what happened, the SMTP error class
 * under a few French words.
 */
export function EmailsSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const status = useQuery(emailStatusQuery)
  const test = useMutation({
    mutationFn: () =>
      unwrap(emailAdminControllerSendTest({ throwOnError: false })),
  })
  const { reset } = test
  useEffect(() => {
    if (open) reset()
  }, [open, reset])

  const configured = status.data?.configured

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={isMobile ? 'bottom' : 'center'}>
        <div className="flex flex-col gap-4 px-4 pt-6 pb-5">
          <div className="flex items-center gap-3 pr-10">
            <span
              aria-hidden
              className={cn(
                'grid size-13 shrink-0 place-items-center rounded-full [&_svg]:size-6',
                configured === false
                  ? 'bg-warning/15 text-warning'
                  : 'bg-success/12 text-success',
              )}
            >
              <MailIcon />
            </span>
            <div className="min-w-0">
              <SheetTitle className="font-heading text-xl font-semibold">
                Emails
              </SheetTitle>
              <SheetDescription className="text-muted-foreground truncate text-sm">
                {status.data?.from ?? '–'}
              </SheetDescription>
            </div>
          </div>

          <p
            className={cn(
              'flex min-h-11 items-center gap-3 text-sm [&_svg]:size-5',
              configured === false && 'text-warning',
            )}
          >
            {configured === false ? (
              <CircleSlashIcon aria-hidden />
            ) : (
              <CircleCheckIcon aria-hidden className="text-success" />
            )}
            {configured === undefined
              ? '\u00a0'
              : configured
                ? 'Serveur d’envoi configuré'
                : 'Pas de serveur d’envoi'}
          </p>

          <Button
            type="button"
            size="lg"
            fullWidth
            disabled={test.isPending || !status.data}
            iconStart={test.isPending ? <Spinner /> : <SendIcon />}
            onClick={() => test.mutate()}
          >
            Envoyer un email de test
          </Button>

          {test.isError && (
            <Outcome
              icon={CircleAlertIcon}
              tone="danger"
              title={
                test.error instanceof ApiRequestError &&
                test.error.status === 429
                  ? 'Trop d’essais : réessaie dans une minute'
                  : 'L’envoi n’a pas pu être demandé'
              }
            />
          )}
          {test.data && <TestOutcome result={test.data} />}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function TestOutcome({ result }: { result: EmailTestResultDto }) {
  if (result.status === 'sent') {
    return (
      <Outcome
        icon={CircleCheckIcon}
        tone="success"
        title={`Envoyé à ${result.to}`}
        detail="Regarde aussi les indésirables."
      />
    )
  }
  if (result.status === 'not_configured') {
    return (
      <Outcome
        icon={CircleSlashIcon}
        tone="warning"
        title="Aucun serveur d’envoi configuré"
        detail="SMTP_HOST n’est pas réglé sur ce serveur."
      />
    )
  }
  return (
    <Outcome
      icon={CircleAlertIcon}
      tone="danger"
      title={smtpErrorLabel(result.error)}
      detail={result.error}
      code
    />
  )
}

const TONES = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-destructive',
} as const

function Outcome({
  icon: Icon,
  tone,
  title,
  detail,
  code = false,
}: {
  icon: LucideIcon
  tone: keyof typeof TONES
  title: string
  detail?: string
  /** The detail is the SMTP error class, shown as code. */
  code?: boolean
}) {
  return (
    <div
      role="status"
      className="bg-muted/40 rounded-control flex items-start gap-3 px-4 py-3 text-sm"
    >
      <Icon aria-hidden className={cn('mt-0.5 size-5 shrink-0', TONES[tone])} />
      <div className="min-w-0">
        <p className="font-medium break-words">{title}</p>
        {detail && (
          <p
            className={cn(
              'text-muted-foreground text-xs break-words',
              code && 'font-mono',
            )}
          >
            {detail}
          </p>
        )}
      </div>
    </div>
  )
}
