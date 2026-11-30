import { Button, Spinner } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleSlashIcon,
  SendIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { emailAdminControllerSendTest } from '#/api'
import type { EmailTestResultDto } from '#/api/types.gen'
import { SettingsGroup } from '#/components/settings/SettingsList'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { emailStatusQuery } from './queries'
import { smtpErrorLabel } from './smtp-error'

/**
 * Réglages › Emails (#677), the admin's only: who Capi's emails come from,
 * whether SMTP is set up, and one button that sends a test email to the
 * admin's own address and says what happened.
 */
export function EmailSettingsPanel() {
  const status = useQuery(emailStatusQuery)
  const test = useMutation({
    mutationFn: () =>
      unwrap(emailAdminControllerSendTest({ throwOnError: false })),
  })

  const configured = status.data?.configured

  return (
    <div className="space-y-5">
      <SettingsGroup label="Envoi des emails">
        <li className="flex min-h-14 items-center gap-3 px-3 py-2 text-sm">
          <span className="w-24 shrink-0 font-medium">Expéditeur</span>
          <span className="text-muted-foreground min-w-0 flex-1 truncate text-right">
            {status.data?.from ?? '–'}
          </span>
        </li>
        <li className="flex min-h-14 items-center gap-3 px-3 py-2 text-sm">
          <span className="w-24 shrink-0 font-medium">Serveur</span>
          <span
            className={cn(
              'min-w-0 flex-1 text-right',
              configured === false ? 'text-warning' : 'text-muted-foreground',
            )}
          >
            {configured === undefined
              ? '–'
              : configured
                ? 'Configuré'
                : 'Pas configuré'}
          </span>
        </li>
      </SettingsGroup>

      <Button
        type="button"
        size="lg"
        className="w-full"
        disabled={test.isPending || !status.data}
        onClick={() => test.mutate()}
      >
        {test.isPending ? <Spinner /> : <SendIcon />}
        Envoyer un email de test
      </Button>

      {test.isError && (
        <Outcome
          icon={CircleAlertIcon}
          tone="danger"
          title={
            test.error instanceof ApiRequestError && test.error.status === 429
              ? 'Trop d’essais : réessaie dans une minute'
              : 'L’envoi n’a pas pu être demandé'
          }
        />
      )}
      {test.data && <TestOutcome result={test.data} />}
    </div>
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
      className="glass-card rounded-card flex items-start gap-3 px-4 py-3 text-sm"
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
