import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  IconDisc,
  Label,
  Switch,
  cn,
} from '@capi/ui'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { assistantOfHost } from '@capi/shared/assistants'
import {
  BotIcon,
  CheckIcon,
  EyeIcon,
  LockIcon,
  PencilIcon,
  PowerIcon,
  Trash2Icon,
  Undo2Icon,
} from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { ReauthSheet } from '#/components/auth'
import { AssistantLogo, CapiMark } from '#/components/brand'
import { needsReauth } from '#/lib/reauth'
import { ROUTES } from '#/lib/routes'
import {
  approveAuthorization,
  authorizationDetailsQuery,
  authorizationErrorMessage,
  denyAuthorization,
  isAssistantOff,
} from './queries'
import type { AuthorizeParams } from './queries'

/** Sends the browser back to the client (claude.ai). Replaced in tests. */
export const leavePage = {
  to: (url: string) => window.location.assign(url),
}

/**
 * Consent page of the remote MCP connection (#78, ADR 0003): which client
 * asks, where the browser goes back to (the trust anchor: the client name is
 * self-declared) and what it may do. Read only unless the owner ticks writes.
 * Approving needs a recent sign-in, like creating an access token.
 * Drawn on the sign-in's blue (`AuthFrame`), with few words: the two logos
 * joined, one row per right, the keys low on a phone.
 */
export function ConsentCard({
  params,
  email,
}: {
  params: AuthorizeParams
  email: string
}) {
  const id = useId()
  const details = useQuery(authorizationDetailsQuery(params))
  const [allowWrite, setAllowWrite] = useState(false)
  const [reauthOpen, setReauthOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const approve = useMutation({
    mutationFn: () => approveAuthorization(params, allowWrite),
    onSuccess: ({ redirectTo }) => leavePage.to(redirectTo),
    onError: (err) => {
      if (needsReauth(err)) {
        setReauthOpen(true)
        return
      }
      setError(authorizationErrorMessage(err))
    },
  })
  const deny = useMutation({
    mutationFn: () => denyAuthorization(params),
    onSuccess: ({ redirectTo }) => leavePage.to(redirectTo),
    onError: (err) => setError(authorizationErrorMessage(err)),
  })
  const pending = approve.isPending || deny.isPending || approve.isSuccess

  if (details.isPending) {
    return (
      <Card className="welcome-card w-full">
        <CardContent>
          <p className="text-muted-foreground text-sm">Chargement…</p>
        </CardContent>
      </Card>
    )
  }

  if (details.isError) {
    return (
      <Card className="welcome-card w-full">
        <CardHeader>
          <CardTitle>Connexion impossible</CardTitle>
          <CardDescription>
            {authorizationErrorMessage(details.error)}
          </CardDescription>
        </CardHeader>
        {isAssistantOff(details.error) && (
          <CardFooter>
            <Button asChild className="w-full">
              <Link
                to={ROUTES.settingsModules}
                search={{ module: 'assistant' }}
              >
                <PowerIcon aria-hidden />
                Allumer l’assistant IA
              </Link>
            </Button>
          </CardFooter>
        )}
      </Card>
    )
  }

  const { clientName, redirectHost, requestedScope } = details.data

  return (
    <>
      <header className="flex w-full flex-col items-center gap-3 text-center max-sm:flex-1 max-sm:justify-center sm:gap-4 [@media(max-height:700px)]:gap-2">
        <ConsentPair host={redirectHost} />
        <h1 className="font-heading text-xl font-semibold sm:text-2xl tracking-tight text-balance">
          <span className="break-words">{clientName}</span> veut voir tes
          comptes
        </h1>
        {/* Where the browser goes back to: the one thing the assistant
            cannot make up. */}
        <p className="bg-muted inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-sm">
          <Undo2Icon aria-hidden className="size-4 shrink-0" />
          <span>
            Retour vers{' '}
            <span className="font-semibold [overflow-wrap:anywhere]">
              {redirectHost}
            </span>
          </span>
        </p>
      </header>

      <section className="card-surface rounded-sheet w-full space-y-1.5 p-3 sm:space-y-3 sm:p-4">
        <ConsentRow
          icon={<EyeIcon />}
          name="Voir"
          detail="Comptes et opérations"
        >
          <span className="bg-primary text-primary-foreground grid size-[28px] place-items-center rounded-full [&>svg]:size-[16px]">
            <CheckIcon aria-hidden strokeWidth={3} />
          </span>
        </ConsentRow>
        {requestedScope === 'write' && (
          <ConsentRow
            icon={<PencilIcon />}
            name={
              <Label htmlFor={`${id}-write`} className="text-sm font-semibold">
                Modifier
              </Label>
            }
            detail="Avec ton accord"
          >
            <Switch
              id={`${id}-write`}
              checked={allowWrite}
              onCheckedChange={setAllowWrite}
              disabled={pending}
            />
          </ConsentRow>
        )}
        <ConsentRow
          icon={<Trash2Icon />}
          name="Supprimer"
          detail="Ni ton compte"
          never
        >
          <span className="text-muted-foreground inline-flex items-center gap-1 text-sm font-semibold [&>svg]:size-4">
            <LockIcon aria-hidden className="max-[360px]:hidden" />
            Jamais
          </span>
        </ConsentRow>
      </section>

      {error && (
        <Alert variant="destructive" className="card-surface w-full">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="w-full space-y-1">
        <Button
          type="button"
          size="xl"
          className="w-full"
          disabled={pending}
          loading={approve.isPending}
          onClick={() => {
            setError(null)
            approve.mutate()
          }}
        >
          Autoriser
        </Button>
        <Button
          type="button"
          variant="secondary"
          ghost
          className="w-full"
          disabled={pending}
          loading={deny.isPending}
          onClick={() => {
            setError(null)
            deny.mutate()
          }}
        >
          Refuser
        </Button>
        <p className="text-muted-foreground pt-1 text-center text-xs text-balance [@media(max-height:700px)]:hidden">
          Seulement si tu viens de le demander dans ton assistant.
        </p>
      </div>

      <ReauthSheet
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        email={email}
        purpose="connecter une application"
        continueLabel="Autoriser"
        continueDescription="Tu peux maintenant autoriser la connexion."
        onContinue={() => {
          setReauthOpen(false)
          approve.mutate()
        }}
      />
    </>
  )
}

const DISC =
  'welcome-card bg-card grid size-[60px] shrink-0 place-items-center rounded-full sm:size-[76px]'

/**
 * Who asks and whom: the assistant's own logo, chosen from the host the
 * browser goes back to (never from the name, which the client declares
 * itself), joined to Capi's mark. An unknown host gets a plain robot.
 */
function ConsentPair({ host }: { host: string }) {
  const assistant = assistantOfHost(host)
  return (
    <div aria-hidden className="flex items-center">
      {assistant ? (
        <AssistantLogo
          id={assistant}
          className={cn(
            DISC,
            'shadow-none ring-0 [&>svg]:size-[32px] sm:[&>svg]:size-[40px]',
          )}
        />
      ) : (
        <span
          className={cn(
            DISC,
            'text-foreground [&>svg]:size-[30px] sm:[&>svg]:size-[38px]',
          )}
        >
          <BotIcon />
        </span>
      )}
      <span className="border-foreground/70 w-[56px] border-t-[3px] sm:w-[72px] border-dotted" />
      <span className={DISC}>
        <CapiMark className="size-[34px] sm:size-[42px]" />
      </span>
    </div>
  )
}

/** One thing the assistant may do: an icon, a word, and its answer. */
function ConsentRow({
  icon,
  name,
  detail,
  never = false,
  children,
}: {
  icon: ReactNode
  name: ReactNode
  detail: string
  /** Something no assistant ever does: drawn without colour. */
  never?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex min-h-[44px] items-center gap-3">
      <IconDisc
        shape="tile"
        size="lg"
        color={never ? null : 'var(--primary)'}
        tone={never ? 'muted' : 'tint'}
      >
        {icon}
      </IconDisc>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">{name}</div>
        <p className="text-muted-foreground text-xs max-[360px]:hidden">
          {detail}
        </p>
      </div>
      {children}
    </div>
  )
}
