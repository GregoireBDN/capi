import type { AssistantId } from '@capi/shared/assistants'
import type { WelcomeStep } from '@capi/shared/welcome'
import {
  CLAUDE_CONNECTORS,
  WELCOME_ASKS,
  WELCOME_ASSISTANTS,
  WELCOME_CONNECT,
  WELCOME_SOON,
} from '@capi/shared/welcome-assistant'
import { Button, Skeleton } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { ArrowRightIcon, CheckIcon, ExternalLinkIcon } from 'lucide-react'
import {
  AssistantLogo,
  CopyBlock,
  useConnectedAssistants,
} from '#/components/access'
import { connectorUrlQuery } from '#/components/oauth'
import { forgetModules } from '#/lib/module-guard'
import { toast } from '#/lib/toast'
import { switchOn } from './first-account'
import { StepTitle } from './parts'

interface StepsProps {
  /** No screen after them: their key reads « C’est parti ». */
  last: boolean
  onGo: (step: WelcomeStep) => void
  onDone: () => void
}

/** The two screens of « Demande à ton IA »; nothing on any other step. */
export function AssistantSteps({
  step,
  ...props
}: StepsProps & { step: WelcomeStep }) {
  if (step === 'assistant') return <AssistantStep {...props} />
  if (step === 'connect') return <ConnectStep {...props} />
  return null
}

/**
 * « Demande à ton IA » (#1910, the owner, 2027-01-01): what one can ask, then
 * the assistants, one a line. Only those seen working go on, the others say
 * « Bientôt disponible ». The « Assistant IA » module is switched on by
 * choosing one, never by going past.
 */
function AssistantStep({ last, onGo, onDone }: StepsProps) {
  const router = useRouter()
  const connected = useConnectedAssistants()
  const choose = useMutation({
    mutationFn: () => switchOn('assistant'),
    onSuccess: async () => {
      forgetModules()
      await router.invalidate()
      onGo('connect')
    },
    onError: () => toast.error('Pas enregistré, réessayez'),
  })
  return (
    <>
      <StepTitle small title="Demande à ton IA" />
      <ul className="flex flex-col items-end gap-2 py-2">
        {WELCOME_ASKS.map((ask) => (
          <li
            key={ask}
            className="track-surface rounded-[20px] rounded-br-[6px] px-[15px] py-2.5 text-[17px] font-medium max-[359px]:py-2 max-[359px]:text-[15px]"
          >
            {ask}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2">
        {WELCOME_ASSISTANTS.map(({ id, name, ready }) => (
          <AssistantRow
            key={id}
            id={id}
            name={name}
            ready={ready}
            linked={connected.includes(id)}
            busy={choose.isPending}
            onSelect={() => choose.mutate()}
          />
        ))}
      </div>
      <Keys
        on={last ? 'C’est parti' : 'Continuer'}
        onBack={() => onGo('worth')}
        onDone={onDone}
      />
    </>
  )
}

function AssistantRow({
  id,
  name,
  ready,
  linked,
  busy,
  onSelect,
}: {
  id: AssistantId
  name: string
  ready: boolean
  linked: boolean
  busy: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      disabled={!ready || busy}
      aria-label={linked ? `${name}, relié` : undefined}
      onClick={onSelect}
      className={cn(
        'rounded-card flex min-h-[64px] w-full min-w-0 items-center gap-3 px-3 text-left text-[18px] font-semibold max-[359px]:gap-2 max-[359px]:px-2 max-[359px]:text-[16px]',
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
        'transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none',
        ready ? 'card-surface' : 'track-surface',
      )}
    >
      <span className="welcome-card">
        <AssistantLogo id={id} size="sm" />
      </span>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {!ready && (
        <span className="text-[14px] font-medium max-[359px]:text-[12px]">
          {WELCOME_SOON}
        </span>
      )}
      {ready && linked && (
        <span className="bg-primary text-primary-foreground grid size-[28px] place-items-center rounded-full [&>svg]:size-[16px]">
          <CheckIcon aria-hidden strokeWidth={3} />
        </span>
      )}
      {ready && !linked && (
        <ArrowRightIcon aria-hidden className="text-primary size-[20px]" />
      )}
    </button>
  )
}

/** Linking Claude: three steps and Capi's address, then it says it is done. */
function ConnectStep({ last, onGo, onDone }: StepsProps) {
  const linked = useConnectedAssistants().includes('claude')
  const url = useQuery(connectorUrlQuery)
  const [open, paste, allow] = WELCOME_CONNECT.steps
  return (
    <>
      <StepTitle
        small
        title={linked ? WELCOME_CONNECT.done : WELCOME_CONNECT.title}
      />
      <ol className="card-surface rounded-card flex flex-col gap-4 p-4">
        <ConnectLine at={1}>
          {open}
          <Button asChild variant="secondary" fullWidth className="mt-2">
            <a href={CLAUDE_CONNECTORS} target="_blank" rel="noreferrer">
              Ouvrir Claude
              <ExternalLinkIcon aria-hidden />
            </a>
          </Button>
        </ConnectLine>
        <ConnectLine at={2}>
          {paste}
          {url.isPending ? (
            <Skeleton className="mt-2 h-20 w-full" />
          ) : url.data ? (
            <CopyBlock
              label={WELCOME_CONNECT.address}
              text={url.data}
              copiedMessage="Adresse copiée"
            />
          ) : (
            <p className="text-muted-foreground mt-1">{WELCOME_CONNECT.off}</p>
          )}
        </ConnectLine>
        <ConnectLine at={3}>{allow}</ConnectLine>
      </ol>
      <Keys
        on={last ? 'C’est parti' : 'Continuer'}
        onBack={() => onGo('assistant')}
        onDone={onDone}
      />
    </>
  )
}

function ConnectLine({
  at,
  children,
}: {
  at: number
  children: React.ReactNode
}) {
  return (
    <li className="flex gap-3 text-[16px]">
      <span
        aria-hidden
        className="bg-primary text-primary-foreground grid size-[26px] shrink-0 place-items-center rounded-full text-[14px] font-semibold"
      >
        <span className="cap-trim">{at}</span>
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  )
}

/** The way back on the left, the way on beside it. */
function Keys({
  on,
  onBack,
  onDone,
}: {
  on: string
  onBack: () => void
  onDone: () => void
}) {
  return (
    <div className="mt-auto grid grid-cols-2 gap-2 sm:mt-0">
      <Button variant="secondary" size="lg" fullWidth onClick={onBack}>
        Retour
      </Button>
      <Button size="lg" fullWidth onClick={onDone}>
        {on}
      </Button>
    </div>
  )
}
