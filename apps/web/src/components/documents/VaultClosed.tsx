import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import type { VaultStatusDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth'
import { dataKeyKeys } from '#/components/data-key'
import { needsReauth } from '#/lib/reauth'
import { STILL_LOCKED, vaultContents } from '@capi/shared/documents'
import {
  VAULT_CHECK_MIN_MS,
  VAULT_FOLDER_TOP,
  VAULT_OK_MS,
} from '@capi/shared/vault-folder'
import type { VaultPhase } from '@capi/shared/vault-folder'
import { VaultFolder } from './VaultFolder'
import { markVaultYes, reducedMotion } from './vault-flight'
import { accountsQuery } from '#/lib/queries'
import {
  afterVaultChanged,
  documentErrorMessage,
  documentsQuery,
  unlockVault,
  vaultLockedReason,
} from './queries'

/**
 * The vault closed: a folder to touch, nothing else to understand (the
 * owner's « Dossier », 2026-12-28). A sign-in too old asks Face ID or the
 * password; a session that does not hold the data key (#789: signed in with
 * a passkey that cannot open it) asks the password here, never a detour
 * through Réglages › Sécurité. The folder stays ajar while it asks.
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
  // Ajar while the vault checks or asks who is there, open once it said
  // yes, never before (the owner, 2026-12-18).
  const [phase, setPhase] = useState<VaultPhase>('closed')
  const askedAt = useRef(0)
  const check = () => {
    askedAt.current = Date.now()
    setPhase('checking')
  }
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: async () => {
      setAsk(null)
      if (!reducedMotion()) {
        await wait(VAULT_CHECK_MIN_MS - (Date.now() - askedAt.current))
        setPhase('ok')
        // The list loads while the folder opens: no spinner after it.
        await Promise.all([
          wait(VAULT_OK_MS),
          queryClient.prefetchQuery(documentsQuery),
          queryClient.prefetchQuery(accountsQuery),
        ])
        markVaultYes()
      }
      await queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })
      await afterVaultChanged(queryClient)
    },
    onError: (error) => {
      const reason = vaultLockedReason(error)
      const asks =
        ((reason === 'key' || reason === 'no-key') && ask !== 'password') ||
        (reason === null && needsReauth(error))
      // Still ajar under the question; shut on a plain refusal.
      setPhase(asks ? 'checking' : 'closed')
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
        style={{ paddingTop: VAULT_FOLDER_TOP }}
        className="flex flex-col items-center overflow-x-clip pb-10"
      >
        {/* The folder alone is what opens the vault: no button, no words
            (the owner, 2026-12-26). */}
        <h2 className="sr-only">Coffre fermé</h2>
        <button
          type="button"
          aria-label={
            status.count > 0
              ? `Ouvrir le coffre, ${vaultContents(status.count, status.usedBytes)}`
              : 'Ouvrir le coffre'
          }
          aria-busy={phase === 'checking'}
          className="focus-visible:ring-ring/85 cursor-pointer rounded-[22px] outline-none transition-[scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-3 active:scale-[0.97]"
          onClick={() => {
            if (phase !== 'closed') return
            check()
            if (!status.keyUnlocked) return setAsk('password')
            unlock.mutate()
          }}
        >
          <VaultFolder phase={phase} />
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
          check()
          unlock.mutate()
        }}
      />
    </>
  )
}

function wait(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, Math.max(0, ms)))
}
