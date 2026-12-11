import { Button } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ReauthSheet } from '#/components/auth/ReauthSheet'
import { OIDC_BRANDS } from '#/components/auth/oidc-brands'
import type { OidcProvider } from '#/api/types.gen'
import { ApiRequestError } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import {
  identitiesQuery,
  identityKeys,
  startLink,
  unlinkProvider,
} from './queries'

const ERROR = 'Une erreur est survenue. Réessayez.'

/**
 * Réglages › Sécurité › Google or Apple (#896, #897): link the account (off
 * to the provider and back here) or unlink it. Both need a recent sign-in.
 * The password and Face ID stay: an outside account never opens the data
 * alone (ADR 0012).
 */
export function OidcCard({
  provider,
  email,
}: {
  provider: OidcProvider
  email: string
}) {
  const { name, Icon } = OIDC_BRANDS[provider]
  const queryClient = useQueryClient()
  const identities = useQuery(identitiesQuery)
  const linked = !!identities.data?.some((row) => row.provider === provider)
  const [reauth, setReauth] = useState<'link' | 'unlink' | null>(null)

  const link = useMutation({
    mutationFn: () => startLink(provider),
    onSuccess: ({ url }) => {
      window.location.assign(url)
    },
    onError: (error) => {
      if (needsReauth(error)) setReauth('link')
      else toast.error(ERROR)
    },
  })

  const unlink = useMutation({
    mutationFn: () => unlinkProvider(provider),
    onSuccess: async () => {
      toast.success(`${name} délié`)
      await queryClient.invalidateQueries({ queryKey: identityKeys.all })
    },
    onError: async (error) => {
      if (needsReauth(error)) setReauth('unlink')
      else if (error instanceof ApiRequestError && error.status === 404)
        await queryClient.invalidateQueries({ queryKey: identityKeys.all })
      else toast.error(ERROR)
    },
  })

  return (
    <>
      <div className="flex flex-col items-center gap-4 py-2">
        <span className="glass-bar grid size-16 place-items-center rounded-full [&_svg]:size-8">
          <Icon />
        </span>
        {identities.isPending ? null : linked ? (
          <Button
            variant="danger"
            ghost
            size="lg"
            fullWidth
            loading={unlink.isPending}
            onClick={() => unlink.mutate()}
          >
            Délier
          </Button>
        ) : (
          <Button
            size="lg"
            fullWidth
            loading={link.isPending}
            onClick={() => link.mutate()}
          >
            Lier mon compte {name}
          </Button>
        )}
      </div>
      <ReauthSheet
        open={reauth !== null}
        onOpenChange={(open) => {
          if (!open) setReauth(null)
        }}
        email={email}
        purpose={reauth === 'unlink' ? `délier ${name}` : `lier ${name}`}
        continueLabel={
          reauth === 'unlink' ? 'Délier' : `Continuer avec ${name}`
        }
        continueVariant={reauth === 'unlink' ? 'danger' : 'primary'}
        onContinue={() => {
          const action = reauth
          setReauth(null)
          if (action === 'unlink') unlink.mutate()
          else link.mutate()
        }}
      />
    </>
  )
}
