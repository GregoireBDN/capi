import {
  Alert,
  AlertDescription,
  Button,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui'
import { DownloadIcon, KeyRoundIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { CopyBlock } from './CopyBlock'
import { captureUrl } from '@capi/shared/accesses'
import {
  captureExample,
  claudeCodeCommand,
  desktopConfig,
  geminiCommand,
  loadServerPath,
  saveServerPath,
  scriptExample,
  SERVER_PATH_PLACEHOLDER,
  SHORTCUT_URL,
  IMAGE_SHORTCUT_URL,
} from './mcp-setup'
import type { McpSetup, TokenTarget } from './mcp-setup'

/**
 * Step 3 of « Connecter » (#329, out of `ConnectSheet`): the token once,
 * inside the blocks to paste, for Claude or Gemini CLI on this Mac (#1056)
 * or for a script.
 */
export function Setup({
  target,
  token,
}: {
  target: TokenTarget
  token: string
}) {
  const [serverPath, setServerPath] = useState('')
  const [pathOpen, setPathOpen] = useState(false)
  // The app's own origin: the web server forwards `/api/*` with the token.
  const apiUrl = typeof window === 'undefined' ? '' : window.location.origin

  useEffect(() => {
    const saved = loadServerPath()
    setServerPath(saved)
    setPathOpen(saved === '')
  }, [])

  const setup: McpSetup = {
    apiUrl,
    token,
    serverPath: serverPath.trim() || SERVER_PATH_PLACEHOLDER,
  }

  return (
    <div className="space-y-4">
      <Alert variant="warning">
        <KeyRoundIcon />
        <AlertDescription>
          {target === 'phone'
            ? 'La clé n’est affichée qu’une fois\u00a0: copiez-la maintenant. Elle ne lit rien, elle note des paiements «\u00a0à confirmer\u00a0».'
            : 'La clé n’est affichée qu’une fois\u00a0: copiez-la maintenant. Elle donne accès à vos finances, gardez-la hors de tout dépôt.'}
        </AlertDescription>
      </Alert>

      {target === 'phone' ? (
        <>
          <CopyBlock
            label="Clé de capture"
            text={token}
            copiedMessage="Clé copiée"
          />
          <CopyBlock
            label="Adresse"
            text={captureUrl(apiUrl)}
            copiedMessage="Adresse copiée"
          />
          {/* The shortcut asks for these two once, at install (#1018). */}
          <Button asChild className="min-h-11 w-full font-medium">
            <a href={SHORTCUT_URL}>
              <DownloadIcon aria-hidden />
              Installer le raccourci «&nbsp;Capi&nbsp;»
            </a>
          </Button>
          {/* Same key and address, for a screenshot or a receipt (#1020). */}
          <Button
            asChild
            variant="secondary"
            className="min-h-11 w-full font-medium"
          >
            <a href={IMAGE_SHORTCUT_URL}>
              <DownloadIcon aria-hidden />
              Installer «&nbsp;Capi · capture&nbsp;»
            </a>
          </Button>
          <CopyBlock label="Essai" text={captureExample(setup)} />
        </>
      ) : target === 'script' ? (
        <>
          <CopyBlock
            label="Clé d’accès"
            text={token}
            copiedMessage="Clé copiée"
          />
          <CopyBlock label="Exemple" text={scriptExample(setup)} />
        </>
      ) : (
        <>
          <ServerPath
            value={serverPath}
            onChange={setServerPath}
            open={pathOpen}
            onOpenChange={setPathOpen}
          />
          {target === 'gemini' ? (
            <GeminiSetup setup={setup} />
          ) : (
            <ClaudeSetup setup={setup} />
          )}
        </>
      )}
    </div>
  )
}

/** Where `apps/mcp/dist/index.js` is on this Mac, remembered once typed. */
function ServerPath({
  value,
  onChange,
  open,
  onOpenChange,
}: {
  value: string
  onChange: (value: string) => void
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const id = useId()
  return (
    <details
      open={open}
      onToggle={(event) => onOpenChange(event.currentTarget.open)}
      className="card-surface rounded-card"
    >
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium">
        {value.trim()
          ? 'Chemin du serveur sur ce Mac'
          : 'Où est le serveur sur ce Mac ?'}
      </summary>
      <div className="p-3">
        <Field>
          <FieldLabel htmlFor={`${id}-path`}>
            Chemin de apps/mcp/dist/index.js
          </FieldLabel>
          <Input
            id={`${id}-path`}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="font-mono"
            placeholder={SERVER_PATH_PLACEHOLDER}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onBlur={() => saveServerPath(value.trim())}
          />
          <FieldDescription>
            Retenu sur cet appareil. Dans le dossier du projet&nbsp;:{' '}
            <code className="font-mono">pnpm --filter @capi/mcp build</code>,
            puis{' '}
            <code className="font-mono">echo $PWD/apps/mcp/dist/index.js</code>.
          </FieldDescription>
        </Field>
      </div>
    </details>
  )
}

type Client = 'desktop' | 'code'

/** Claude Desktop's config file, or Claude Code's command. */
function ClaudeSetup({ setup }: { setup: McpSetup }) {
  const [client, setClient] = useState<Client>('desktop')
  return (
    <>
      <SegmentedControl
        value={client}
        onValueChange={setClient}
        fullWidth
        aria-label="Application Claude"
      >
        <SegmentedControlItem value="desktop">
          Claude Desktop
        </SegmentedControlItem>
        <SegmentedControlItem value="code">Claude Code</SegmentedControlItem>
      </SegmentedControl>

      {client === 'desktop' ? (
        <>
          <p className="text-sm">
            Dans Claude Desktop&nbsp;: Réglages › Développeur › «&nbsp;Modifier
            la configuration&nbsp;». Collez ce bloc, enregistrez, puis quittez
            et rouvrez Claude.
          </p>
          <CopyBlock
            label="claude_desktop_config.json"
            text={desktopConfig(setup)}
            copiedMessage="Configuration copiée"
          />
          <p className="text-muted-foreground text-xs">
            D’autres serveurs y sont déjà&nbsp;? Ajoutez seulement
            «&nbsp;finances&nbsp;» à leur liste «&nbsp;mcpServers&nbsp;».
          </p>
        </>
      ) : (
        <>
          <p className="text-sm">
            Dans un terminal, puis vérifiez avec{' '}
            <code className="font-mono">claude mcp list</code> :
          </p>
          <CopyBlock
            label="Commande"
            text={claudeCodeCommand(setup)}
            copiedMessage="Commande copiée"
          />
        </>
      )}
    </>
  )
}

/** Gemini CLI's command (#1056): the same local server, user scope. */
function GeminiSetup({ setup }: { setup: McpSetup }) {
  return (
    <>
      <p className="text-sm">
        Dans un terminal, puis lancez <code className="font-mono">gemini</code>{' '}
        et tapez <code className="font-mono">/mcp</code> pour vérifier&nbsp;:
      </p>
      <CopyBlock
        label="Commande"
        text={geminiCommand(setup)}
        copiedMessage="Commande copiée"
      />
    </>
  )
}
