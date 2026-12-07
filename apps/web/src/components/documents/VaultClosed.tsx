import { Button, EmptyState, Spinner } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LockIcon, ScanFaceIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { VaultStatusDto } from '#/api/types.gen'
import { ReauthSheet } from '#/components/auth/ReauthSheet'
import { dataKeyKeys } from '#/components/data-key/queries'
import { needsReauth } from '#/lib/reauth'
import { formatSize } from './document-groups'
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
  const unlock = useMutation({
    mutationFn: unlockVault,
    onSuccess: async () => {
      setAsk(null)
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
      <EmptyState
        variant="page"
        icon={<LockIcon />}
        tone="var(--chart-1)"
        title="Coffre fermé"
        description={
          status.count > 0
            ? `${status.count} document${status.count > 1 ? 's' : ''} · ${formatSize(status.usedBytes)}`
            : undefined
        }
        actions={
          <Button
            iconStart={unlock.isPending ? <Spinner /> : <ScanFaceIcon />}
            disabled={unlock.isPending}
            onClick={() =>
              status.keyUnlocked ? unlock.mutate() : setAsk('password')
            }
          >
            Ouvrir
          </Button>
        }
      />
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
