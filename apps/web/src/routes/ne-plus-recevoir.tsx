import { checkedSearch } from '#/lib/checked-search'
import { Button } from '@capi/ui'
import { useMutation } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { BellOffIcon, CheckIcon } from 'lucide-react'
import { z } from 'zod'
import { unsubscribeControllerUnsubscribe } from '#/api'
import { AuthFrame, AuthPanel } from '#/components/auth'
import { kindWords } from '@capi/shared/notifications'
import { unwrap } from '#/lib/queries'
import { ErrorScreen } from '#/components/errors'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/ne-plus-recevoir')({
  validateSearch: checkedSearch(
    z.object({
      u: z.string().optional(),
      k: z.string().optional(),
      t: z.string().optional(),
    }),
  ),
  component: UnsubscribePage,
})

/**
 * « Ne plus recevoir » (#580): the link at the foot of a notification email.
 * No sign-in; one tap stops that notification by email (a link opened by a
 * mail scanner changes nothing). It stays on the phone when it was on both.
 */
function UnsubscribePage() {
  const { u, k, t } = Route.useSearch()
  const name = k ? kindWords(k)?.title : undefined
  const stop = useMutation({
    mutationFn: () =>
      unwrap(
        unsubscribeControllerUnsubscribe({
          body: { user: u!, kind: k!, token: t! },
          throwOnError: false,
        }),
      ),
  })

  if (!u || !k || !t || !name || stop.isError) {
    return (
      <AuthFrame>
        <AuthPanel>
          <ErrorScreen kind="link" heading="h1" className="p-0" />
          <p className="text-muted-foreground text-center text-sm text-balance">
            Réglez vos notifications dans Capi, Réglages.
          </p>
          <Button asChild size="lg" fullWidth>
            <a href={ROUTES.auth}>Ouvrir Capi</a>
          </Button>
        </AuthPanel>
      </AuthFrame>
    )
  }

  return (
    <AuthFrame>
      <AuthPanel title={`« ${name} »`}>
        {stop.isSuccess ? (
          <p className="text-success-foreground dark:text-success flex items-center justify-center gap-2 py-2 text-sm font-semibold">
            <CheckIcon aria-hidden className="size-4" />
            {stop.data.stillOnPhone
              ? 'Plus d’email, toujours sur le téléphone'
              : 'Plus d’email'}
          </p>
        ) : (
          <Button
            size="lg"
            fullWidth
            iconStart={<BellOffIcon />}
            loading={stop.isPending}
            onClick={() => stop.mutate()}
          >
            Ne plus recevoir par email
          </Button>
        )}
      </AuthPanel>
    </AuthFrame>
  )
}
