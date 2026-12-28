import { Button } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ReauthSheet } from '#/components/auth'
import { ApiRequestError } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import { GoogleLink } from './GoogleLink'
import {
  identitiesQuery,
  identityKeys,
  startLink,
  unlinkProvider,
} from './queries'

const ERROR = 'Une erreur est survenue. Réessayez.'

/**
 * Réglages › Sécurité › Google (#896): Capi and Google joined or not
 * (`GoogleLink`, #1520), then link a Google account (off to Google and back
 * here) or unlink it. Both need a recent sign-in. The password and
 * Face ID stay: Google never opens the data alone (ADR 0012).
 */
export function GoogleCard({ email }: { email: string }) {
  const queryClient = useQueryClient()
  const identities = useQuery(identitiesQuery)
  // Google is the only provider so far (#897 adds Apple).
  const linked = (identities.data?.length ?? 0) > 0
  const [reauth, setReauth] = useState<'link' | 'unlink' | null>(null)

  const link = useMutation({
    mutationFn: () => startLink('google'),
    onSuccess: ({ url }) => {
      window.location.assign(url)
    },
    onError: (error) => {
      if (needsReauth(error)) setReauth('link')
      else toast.error(ERROR)
    },
  })

  const unlink = useMutation({
    mutationFn: () => unlinkProvider('google'),
    onSuccess: async () => {
      toast.success('Google délié')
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
        {identities.data && (
          <GoogleLink linkedAt={identities.data[0]?.linkedAt ?? null} />
        )}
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
            Lier mon compte Google
          </Button>
        )}
      </div>
      <ReauthSheet
        open={reauth !== null}
        onOpenChange={(open) => {
          if (!open) setReauth(null)
        }}
        email={email}
        purpose={reauth === 'unlink' ? 'délier Google' : 'lier Google'}
        continueLabel={reauth === 'unlink' ? 'Délier' : 'Continuer avec Google'}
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
