import { Button, Spinner } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LockKeyholeOpenIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { VaultStatusDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth'
import { dataKeyKeys } from '#/components/data-key'
import { needsReauth } from '#/lib/reauth'
import { STILL_LOCKED, vaultContents } from '@capi/shared/documents'
import { VAULT_OPENING_MS, VaultDoor } from './VaultDoor'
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
  // The door moves once the vault said yes, never before (the owner,
  // 2026-12-18); while it checks, only the button shows the wait.
  const [phase, setPhase] = useState<VaultPhase>('closed')
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: async () => {
      setAsk(null)
      if (!reducedMotion()) {
        setPhase('opening')
        // The list loads while the door swings: no spinner after it.
        await Promise.all([
          wait(VAULT_OPENING_MS),
          queryClient.prefetchQuery(documentsQuery),
          queryClient.prefetchQuery(accountsQuery),
        ])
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
        {/* The words never change (the owner, 2026-12-26): they only
            leave with the button as the door opens. */}
        <div className="space-y-1 transition-opacity duration-150 group-data-[phase=opening]/vault:opacity-0">
          <h2 className="text-lg font-semibold tracking-tight">Coffre fermé</h2>
          {status.count > 0 && (
            <p className="text-muted-foreground text-sm">
              {vaultContents(status.count, status.usedBytes)}
            </p>
          )}
        </div>
        <Button
          size="xl"
          pill
          iconStart={
            phase === 'checking' ? <Spinner /> : <LockKeyholeOpenIcon />
          }
          aria-busy={phase === 'checking'}
          className="w-full max-w-56 transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-data-[phase=opening]/vault:opacity-0 active:scale-[0.97] data-[busy]:pointer-events-none"
          data-busy={phase !== 'closed' || undefined}
          onClick={() => {
            if (phase !== 'closed') return
            if (!status.keyUnlocked) return setAsk('password')
            setPhase('checking')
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
          setPhase('checking')
          unlock.mutate()
        }}
      />
    </>
  )
}

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function wait(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, Math.max(0, ms)))
}
