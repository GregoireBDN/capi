import { Alert, AlertDescription, Button, Skeleton } from '@capi/ui'
import { GlobeLockIcon } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { CONNECTOR_WORDS } from '@capi/shared/assistant-connectors'
import { connectorUrlQuery } from '#/components/oauth'
import { CopyBlock } from './CopyBlock'
import { StepDialog } from './StepDialog'

/**
 * An assistant's connector (#329, ChatGPT #1055, the Gemini app #1056): the
 * address to paste in claude.ai, chatgpt.com or gemini.google.com, then the owner approves on this app's consent
 * page (`/oauth/authorize`), where the permissions are chosen. Only offered
 * while remote access is on (#328).
 */
export function ConnectorSheet({
  assistant,
  onClose,
}: {
  /** The assistant whose sheet is open, or `null` when closed. */
  assistant: keyof typeof CONNECTOR_WORDS | null
  onClose: () => void
}) {
  const open = assistant !== null
  const texts = CONNECTOR_WORDS[assistant ?? 'claude']
  const url = useQuery({ ...connectorUrlQuery, enabled: open })

  return (
    <StepDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label={texts.label}
      description={texts.description}
      title="Ajoutez Capi comme connecteur"
      action={
        <Button
          type="button"
          className="min-h-11 flex-1 font-medium"
          onClick={onClose}
        >
          Terminé
        </Button>
      }
    >
      <div className="space-y-4">
        {'notice' in texts && (
          <Alert>
            <GlobeLockIcon />
            <AlertDescription>{texts.notice}</AlertDescription>
          </Alert>
        )}
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {texts.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {url.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : url.data ? (
          <CopyBlock
            label="Adresse du connecteur"
            text={url.data}
            copiedMessage="Adresse copiée"
          />
        ) : (
          <p className="text-destructive text-sm">
            Adresse introuvable&nbsp;: l’accès à distance n’est pas joignable.
          </p>
        )}
      </div>
    </StepDialog>
  )
}
