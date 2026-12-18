import { Button, Spinner } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ScanFaceIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { VaultStatusDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth'
import { dataKeyKeys } from '#/components/data-key'
import { needsReauth } from '#/lib/reauth'
import { formatSize } from './document-groups'
import { VAULT_OPENING_MS, VaultDoor } from './VaultDoor'
import {
  afterVaultChanged,
  documentErrorMessage,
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
  // The door opens once the vault said yes, never before (#1093).
  const [opening, setOpening] = useState(false)
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: async () => {
      setAsk(null)
      if (!reducedMotion()) {
        setOpening(true)
        await new Promise((done) => setTimeout(done, VAULT_OPENING_MS))
      }
      await queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })
      await afterVaultChanged(queryClient)
    },
    onError: (error) => {
      const reason = vaultLockedReason(error)
      if (reason === 'key' || reason === 'no-key') {
        // Still locked right after the password: say so, never loop.
        if (ask === 'password') {
          setAsk(null)
          toast.error('Le coffre ne s’est pas ouvert. Réessayez.')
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
        className="flex flex-col items-center gap-5 pt-4 text-center"
      >
        <VaultDoor opening={opening} />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight">
            {opening ? 'Ouverture…' : 'Coffre fermé'}
          </h2>
          {status.count > 0 && (
            <p className="text-muted-foreground text-sm">
              {`${status.count} document${status.count > 1 ? 's' : ''} · ${formatSize(status.usedBytes)}`}
            </p>
          )}
        </div>
        <Button
          iconStart={
            unlock.isPending && !opening ? <Spinner /> : <ScanFaceIcon />
          }
          disabled={unlock.isPending || opening}
          onClick={() =>
            status.keyUnlocked ? unlock.mutate() : setAsk('password')
          }
        >
          Ouvrir
        </Button>
      </section>
      <ReauthSheet
        open={ask !== null}
        onOpenChange={(next) => {
          if (!next) setAsk(null)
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
        onContinue={() => unlock.mutate()}
      />
    </>
  )
}

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
