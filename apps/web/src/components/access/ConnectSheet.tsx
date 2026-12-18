import { Button, ChoiceTiles } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ClockIcon, PlugIcon, ShieldIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { AccessTokenScope, CreatedAccessTokenDto } from '#/api/types.gen'
import {
  accessTokenErrorMessage,
  accessTokenKeys,
  createAccessToken,
} from '#/components/access-tokens'
import { ReauthSheet } from '#/components/auth'
import { needsReauth } from '#/lib/reauth'
import { SCOPE_DESCRIPTIONS, SCOPE_LABELS } from './access-labels'
import { uniqueName } from './mcp-setup'
import type { TokenTarget } from './mcp-setup'
import { Setup } from './LocalSetup'
import { StepDialog } from './StepDialog'

export type { TokenTarget }

const NAMES: Record<TokenTarget, string> = {
  mac: 'Claude sur Mac',
  gemini: 'Gemini CLI',
  script: 'Script',
  phone: 'Téléphone',
}

/** The assistant a target is, for the titles; a script is none. */
const ASSISTANT_NAMES: Record<TokenTarget, string | null> = {
  mac: 'Claude',
  gemini: 'Gemini',
  script: null,
  phone: null,
}

const LABELS: Record<TokenTarget, string> = {
  mac: 'Connecter Claude sur ce Mac',
  gemini: 'Connecter Gemini CLI sur ce Mac',
  script: 'Connecter un script',
  phone: 'Clé de capture',
}

/** Durations, in days; `null` = no end. */
const DURATIONS: { days: number | null; label: string }[] = [
  { days: 30, label: '30 jours' },
  { days: 90, label: '90 jours' },
  { days: 365, label: '1 an' },
  { days: null, label: 'Sans limite' },
]

type Step = 'scope' | 'duration' | 'setup'
const STEP_NUMBER: Record<Step, number> = { scope: 1, duration: 2, setup: 3 }

/**
 * « Connecter Claude » for the Mac or a script (#329), one decision per
 * screen: what it may do, for how long, then the ready-to-paste setup with
 * the token in it. The token is shown once: it lives in this component's
 * state only and is forgotten when the sheet closes. Creating it needs a
 * fresh session: `ReauthSheet` opens over the flow and the creation resumes.
 */
/** What re-authenticating is for, per target. */
const PURPOSES: Record<TokenTarget, string> = {
  mac: 'connecter Claude',
  gemini: 'connecter Gemini',
  script: 'créer l’accès',
  phone: 'créer la clé',
}

/**
 * The capture key (#1017) can only note payments: no « Accès » step, it
 * starts at the duration.
 */
const fixedScope = (target: TokenTarget): AccessTokenScope | null =>
  target === 'phone' ? 'capture' : null

/** The title of each step: a script is never « Claude » (#1053). */
function stepTitle(step: Step, shown: TokenTarget): string {
  if (shown === 'phone' && step === 'setup') return 'Votre clé de capture'
  const assistant = ASSISTANT_NAMES[shown]
  if (step === 'scope')
    return `Que peut faire ${assistant ?? 'ce script'}\u00a0?`
  if (step === 'duration') return 'Pour combien de temps\u00a0?'
  return assistant ? 'Collez cette configuration' : 'Votre clé d’accès'
}

export function ConnectSheet({
  target,
  onClose,
  email,
  takenNames,
}: {
  /** The target being connected; `null` when closed. */
  target: TokenTarget | null
  onClose: () => void
  /** The owner's email, for the re-authentication. */
  email: string
  /** Names of the active tokens, so the new one gets its own. */
  takenNames: readonly string[]
}) {
  const queryClient = useQueryClient()
  const open = target !== null
  const [shown, setShown] = useState<TokenTarget>('mac')
  const [step, setStep] = useState<Step>('scope')
  const [scope, setScope] = useState<AccessTokenScope>('read')
  const [created, setCreated] = useState<CreatedAccessTokenDto | null>(null)
  const [reauthOpen, setReauthOpen] = useState(false)
  const [pendingDays, setPendingDays] = useState<number | null>(null)

  // A fresh flow on every opening; the token is dropped on close.
  useEffect(() => {
    if (target === null) {
      setCreated(null)
      return
    }
    setShown(target)
    const fixed = fixedScope(target)
    setStep(fixed ? 'duration' : 'scope')
    setScope(fixed ?? 'read')
    setCreated(null)
    setReauthOpen(false)
  }, [target])

  const create = useMutation({
    mutationFn: (days: number | null) =>
      createAccessToken({
        name: uniqueName(NAMES[shown], takenNames),
        scope,
        expiresInDays: days,
      }),
    onSuccess: async (token) => {
      setCreated(token)
      setStep('setup')
      await queryClient.invalidateQueries({ queryKey: accessTokenKeys.all })
    },
    onError: (error, days) => {
      if (needsReauth(error)) {
        setPendingDays(days)
        setReauthOpen(true)
      } else toast.error(accessTokenErrorMessage(error))
    },
  })

  const title = stepTitle(step, shown)
  const fixed = fixedScope(shown) !== null

  return (
    <>
      <StepDialog
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose()
        }}
        label={LABELS[shown]}
        description={
          fixed
            ? 'Sa durée, puis la clé à copier.'
            : 'Ce que l’accès permet, sa durée, puis la configuration à coller.'
        }
        title={title}
        step={fixed ? [STEP_NUMBER[step] - 1, 2] : [STEP_NUMBER[step], 3]}
        onBack={
          step === 'duration' && !fixed ? () => setStep('scope') : undefined
        }
        next={
          step === 'scope' ? { onSelect: () => setStep('duration') } : undefined
        }
        steps={{
          current: step,
          // Back to « Accès » from the duration; the token, once shown,
          // is not left.
          onSelect:
            step === 'duration' && !fixed ? () => setStep('scope') : undefined,
          steps: [
            ...(fixed
              ? []
              : [
                  {
                    key: 'scope' as const,
                    label: 'Accès',
                    icon: <ShieldIcon aria-hidden />,
                  },
                ]),
            {
              key: 'duration',
              label: 'Durée',
              icon: <ClockIcon aria-hidden />,
              disabled: step === 'scope',
            },
            {
              key: 'setup',
              label: 'Installer',
              icon: <PlugIcon aria-hidden />,
              disabled: step !== 'setup',
            },
          ],
        }}
        action={
          step === 'setup' ? (
            <Button
              type="button"
              className="min-h-11 flex-1 font-medium"
              onClick={onClose}
            >
              Terminé
            </Button>
          ) : undefined
        }
      >
        {step === 'scope' && (
          <ChoiceTiles
            aria-label="Ce qu’il peut faire"
            layout="rows"
            advance
            options={(['read', 'write'] as const).map((value) => ({
              value,
              label: SCOPE_LABELS[value],
              description: SCOPE_DESCRIPTIONS[value],
            }))}
            value={scope}
            onValueChange={(value) => {
              setScope(value)
              setStep('duration')
            }}
          />
        )}
        {step === 'duration' && (
          <>
            <ChoiceTiles
              aria-label="Durée"
              layout="rows"
              advance
              disabled={create.isPending}
              options={DURATIONS.map((duration) => ({
                value: duration.label,
                label: duration.label,
              }))}
              value={null}
              onValueChange={(label) =>
                create.mutate(
                  DURATIONS.find((duration) => duration.label === label)!.days,
                )
              }
            />
            <p
              className="text-muted-foreground pt-3 text-sm"
              aria-live="polite"
            >
              {create.isPending
                ? 'Création de l’accès…'
                : 'Vous pourrez le révoquer à tout moment.'}
            </p>
          </>
        )}
        {step === 'setup' && created && (
          <Setup target={shown} token={created.token} />
        )}
      </StepDialog>
      <ReauthSheet
        open={reauthOpen}
        onOpenChange={setReauthOpen}
        email={email}
        purpose={PURPOSES[shown]}
        continueLabel="Créer l’accès"
        continueDescription="Vous pouvez maintenant créer l’accès."
        onContinue={() => {
          setReauthOpen(false)
          create.mutate(pendingDays)
        }}
      />
    </>
  )
}
