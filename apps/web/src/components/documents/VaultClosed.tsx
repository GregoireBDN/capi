import { Button, Spinner } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ScanFaceIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import type { VaultStatusDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth'
import { dataKeyKeys } from '#/components/data-key'
import { needsReauth } from '#/lib/reauth'
import { formatSize } from './document-groups'
import {
  VAULT_OK_MS,
  VAULT_ENTER_MS,
  VAULT_OPENING_MS,
  VAULT_SCAN_MIN_MS,
  VaultDoor,
} from './VaultDoor'
import type { VaultPhase } from './VaultDoor'
import { diveIn } from './vault-dive'
import { accountsQuery } from '#/lib/queries'
import {
  afterVaultChanged,
  documentErrorMessage,
  documentsQuery,
  unlockVault,
  vaultLockedReason,
} from './queries'

/**
 * The vault closed: a lock and « Ouvrir », nothing else to understand. A
 * sign-in too old asks Face ID or the password; a session that does not
 * hold the data key (#789: signed in with a passkey that cannot open it)
 * asks the password here, never a detour through Réglages › Sécurité.
 */
export function VaultClosed({
  status,
  email,
}: {
  status: VaultStatusDto
  email: string
}) {
  const queryClient = useQueryClient()
  const [ask, setAsk] = useState<'reauth' | 'password' | null>(null)
  // The face scan while the vault checks, the door once it said yes,
  // never before (the owner, 2026-12-18).
  const [phase, setPhase] = useState<VaultPhase>('closed')
  const scanStart = useRef(0)
  const scan = () => {
    scanStart.current = Date.now()
    setPhase('scanning')
  }
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: async () => {
      setAsk(null)
      if (!reducedMotion()) {
        await wait(VAULT_SCAN_MIN_MS - (Date.now() - scanStart.current))
        setPhase('ok')
        await wait(VAULT_OK_MS)
        setPhase('opening')
        // The list loads while the door swings: no spinner after it.
        await Promise.all([
          wait(VAULT_OPENING_MS),
          queryClient.prefetchQuery(documentsQuery),
          queryClient.prefetchQuery(accountsQuery),
        ])
        setPhase('entering')
        await wait(VAULT_ENTER_MS)
      }
      const swap = async () => {
        await queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })
        await afterVaultChanged(queryClient)
      }
      await (reducedMotion() ? swap() : diveIn(swap))
    },
    onError: (error) => {
      setPhase('closed')
      const reason = vaultLockedReason(error)
      if (reason === 'key' || reason === 'no-key') {
        // Still locked right after the password: say so, never loop.
        if (ask === 'password') {
          setAsk(null)
          toast.error(STILL_LOCKED[reason].title, {
            description: STILL_LOCKED[reason].description,
          })
        } else setAsk('password')
      } else if (needsReauth(error)) setAsk('reauth')
      else toast.error(documentErrorMessage(error))
    },
  })

  return (
    <>
      {/* On the page, no card (the owner, 2026-12-18). */}
      <section
        aria-label="Coffre"
        data-phase={phase}
        style={{ viewTransitionName: 'vault' }}
        className="group/vault flex flex-col items-center gap-5 overflow-x-clip pt-4 text-center"
      >
        <VaultDoor phase={phase} />
        <div className="space-y-1 transition-opacity duration-150 group-data-[phase=entering]/vault:opacity-0">
          <h2 className="text-lg font-semibold tracking-tight">
            {PHASE_TITLES[phase]}
          </h2>
          {status.count > 0 && (
            <p className="text-muted-foreground text-sm">
              {`${status.count} document${status.count > 1 ? 's' : ''} · ${formatSize(status.usedBytes)}`}
            </p>
          )}
        </div>
        <Button
          iconStart={
            unlock.isPending && phase === 'closed' ? (
              <Spinner />
            ) : (
              <ScanFaceIcon />
            )
          }
          disabled={unlock.isPending || phase !== 'closed'}
          className="transition-opacity duration-150 group-data-[phase=entering]/vault:opacity-0!"
          onClick={() => {
            if (!status.keyUnlocked) return setAsk('password')
            scan()
            unlock.mutate()
          }}
        >
          Ouvrir
        </Button>
      </section>
      <ReauthSheet
        open={ask !== null}
        onOpenChange={(next) => {
          if (!next) setAsk(null)
          if (!next && !unlock.isPending) setPhase('closed')
        }}
        email={email}
        purpose="ouvrir le coffre"
        title="Ouvrir le coffre"
        description={
          ask === 'password'
            ? 'Votre mot de passe, une fois sur cet appareil.'
            : 'Face ID ou mot de passe.'
        }
        passwordOnly={ask === 'password'}
        onContinue={() => {
          scan()
          unlock.mutate()
        }}
      />
    </>
  )
}

/**
 * Still locked right after the password: what went wrong and what to do,
 * never a bare « Réessayez » (the owner, 2026-12-18).
 */
const STILL_LOCKED: Record<
  'key' | 'no-key',
  { title: string; description: string }
> = {
  key: {
    title:
      'Mot de passe accepté, mais la clé des documents ne s’est pas ouverte.',
    description:
      'Déconnectez-vous, puis reconnectez-vous avec votre mot de passe : le coffre s’ouvrira ensuite.',
  },
  'no-key': {
    title: 'Votre compte n’a pas encore de clé pour les documents.',
    description:
      'Elle se crée à la prochaine connexion avec le mot de passe : déconnectez-vous, puis reconnectez-vous.',
  },
}

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const PHASE_TITLES: Record<VaultPhase, string> = {
  closed: 'Coffre fermé',
  scanning: 'Vérification…',
  ok: 'C’est vous',
  opening: 'Ouverture…',
  entering: 'Ouverture…',
}

function wait(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, Math.max(0, ms)))
}
