import { Button, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { connectorUrlQuery } from '#/components/oauth'
import { CopyBlock } from './CopyBlock'
import { StepDialog } from './StepDialog'

/** What each assistant's sheet says: its name and where to paste. */
const TEXTS = {
  claude: {
    label: 'Connecter Claude sur le téléphone et claude.ai',
    description: 'L’adresse du connecteur à coller dans Claude.',
    steps: [
      'Dans claude.ai (sur ordinateur)\u00a0: Paramètres › Connecteurs › «\u00a0Ajouter un connecteur personnalisé\u00a0». Il sera aussi dans l’app Claude du téléphone.',
      'Nommez-le «\u00a0Capi\u00a0» et collez cette adresse.',
      'Claude ouvre ensuite cette app\u00a0: vous validerez l’accès sur cette page, en lecture seule ou avec le droit de classer.',
    ],
  },
  chatgpt: {
    label: 'Connecter ChatGPT sur chatgpt.com',
    description: 'L’adresse du serveur à coller dans ChatGPT.',
    steps: [
      'Sur chatgpt.com (sur ordinateur)\u00a0: Plugins › + › «\u00a0Add custom MCP server\u00a0».',
      'Nommez-le «\u00a0Capi\u00a0», collez cette adresse, authentification OAuth, puis «\u00a0Create as a plugin\u00a0».',
      'ChatGPT ouvre ensuite cette app\u00a0: vous validerez l’accès sur cette page. Dans une conversation, tapez @ puis Capi.',
    ],
  },
} as const

/**
 * An assistant's connector (#329, ChatGPT #1055): the address to paste in
 * claude.ai or chatgpt.com, then the owner approves on this app's consent
 * page (`/oauth/authorize`), where the permissions are chosen. Only offered
 * while remote access is on (#328).
 */
export function ConnectorSheet({
  assistant,
  onClose,
}: {
  /** The assistant whose sheet is open, or `null` when closed. */
  assistant: keyof typeof TEXTS | null
  onClose: () => void
}) {
  const open = assistant !== null
  const texts = TEXTS[assistant ?? 'claude']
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
