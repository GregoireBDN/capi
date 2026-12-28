import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import type { VaultStatusDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth'
import { dataKeyKeys } from '#/components/data-key'
import { needsReauth } from '#/lib/reauth'
import { STILL_LOCKED, vaultContents } from '@capi/shared/documents'
import {
  VAULT_OK_MS,
  VAULT_SCAN_MAX_WIDTH,
  VAULT_SCAN_MIN_MS,
} from '@capi/shared/vault-scan'
import type { VaultPhase } from '@capi/shared/vault-scan'
import { VaultScan } from './VaultScan'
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
  // The face scan while the vault checks, the green yes once it said so,
  // never before (the owner, 2026-12-18).
  const [phase, setPhase] = useState<VaultPhase>('closed')
  const scanStart = useRef(0)
  const scan = () => {
    scanStart.current = Date.now()
    setPhase('checking')
  }
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: async () => {
      setAsk(null)
      if (!reducedMotion()) {
        await wait(VAULT_SCAN_MIN_MS - (Date.now() - scanStart.current))
        setPhase('ok')
        // The list loads while the ring draws: no spinner after it.
        await Promise.all([
          wait(VAULT_OK_MS),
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
        className="flex flex-col items-center overflow-x-clip pt-6"
      >
        {/* The face scan alone, as wide as the page allows, is what opens
            the vault: no button, no words (the owner, 2026-12-26). */}
        <h2 className="sr-only">Coffre fermé</h2>
        <button
          type="button"
          aria-label={
            status.count > 0
              ? `Ouvrir le coffre, ${vaultContents(status.count, status.usedBytes)}`
              : 'Ouvrir le coffre'
          }
          aria-busy={phase === 'checking'}
          style={{ maxWidth: VAULT_SCAN_MAX_WIDTH }}
          className="focus-visible:ring-ring/85 w-full cursor-pointer rounded-[20%] outline-none transition-[scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-3 active:scale-[0.97]"
          onClick={() => {
            if (phase !== 'closed') return
            if (!status.keyUnlocked) return setAsk('password')
            scan()
            unlock.mutate()
          }}
        >
          <VaultScan phase={phase} />
        </button>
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

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function wait(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, Math.max(0, ms)))
}
