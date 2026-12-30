import { checkedSearch } from '#/lib/checked-search'
import {
  authControllerResendVerification,
  authControllerVerifyEmail,
} from '#/api'
import { isRateLimited, rateLimitMessage } from '#/lib/api-errors'
import { useAuth } from '#/lib/auth-context'
import { forgetCurrentUser } from '#/lib/current-user'
import { newProof } from '#/lib/proof-of-work'
import { useSignOut } from '#/lib/use-sign-out'
import { ErrorScreen } from '#/components/errors'
import { ROUTES } from '#/lib/routes'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { AuthFooter, AuthFrame, AuthPanel } from '#/components/auth'
import { Button, Spinner, cn } from '@capi/ui'
import {
  CheckCircle2Icon,
  LogInIcon,
  MailIcon,
  RefreshCwIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import { welcomeFollowsEmail } from '#/lib/welcome-resume'
import {
  forgetVerifyLink,
  keepVerifyLink,
  keptVerifyLink,
} from '#/lib/kept-verify-link'
import { z } from 'zod'

export const Route = createFileRoute('/verify-email')({
  validateSearch: checkedSearch(z.object({ token: z.string().optional() })),
  component: VerifyEmailPage,
})

/** The welcome for an account just made (#1693), else the dashboard. */
const nextPage = () => (welcomeFollowsEmail() ? ROUTES.welcome : ROUTES.home)

/** `signIn`: the link counts only from its account's session (#1747). */
type Status = 'idle' | 'loading' | 'success' | 'error' | 'signIn'

function VerifyEmailPage() {
  const { token } = Route.useSearch()
  const navigate = useNavigate()
  const { user, refresh } = useAuth()
  const signOut = useSignOut()
  const [status, setStatus] = useState<Status>(token ? 'loading' : 'idle')
  const waiting = !token && !!user && !user.emailVerifiedAt

  // The link is often opened elsewhere (Mail opens Safari, not the installed
  // app): this page asks again every few seconds and when it comes back to
  // the screen, and goes on by itself once the address is verified (#567).
  const check = useCallback(async () => {
    if (document.visibilityState === 'visible') await refresh()
  }, [refresh])
  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => void check(), 4000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [waiting, check])
  useEffect(() => {
    if (token || !user?.emailVerifiedAt) return
    forgetCurrentUser()
    void navigate({ to: nextPage() })
  }, [token, user?.emailVerifiedAt, navigate])
  const [resending, setResending] = useState(false)
  const [resendSent, setResendSent] = useState(false)

  const userId = user?.id
  useEffect(() => {
    // The link of this address, or the one kept while signing in (#1747).
    const link = token ?? (userId ? keptVerifyLink() : null)
    if (!link) return

    authControllerVerifyEmail({ body: { token: link }, throwOnError: false })
      .then((res) => {
        if (res.response?.status === 401) {
          keepVerifyLink(link)
          setStatus('signIn')
          return
        }
        forgetVerifyLink()
        setStatus(res.error ? 'error' : 'success')
      })
      .catch(() => setStatus('error'))
  }, [token, userId])

  async function onResend() {
    setResending(true)
    // The anti-bot check (#567): solved now, this page sends it rarely.
    const res = await authControllerResendVerification({
      body: { proof: await newProof() },
      throwOnError: false,
    })
    setResending(false)
    if (res.error) {
      toast.error(
        isRateLimited(res.response)
          ? rateLimitMessage(res.response)
          : 'Email pas envoyé, réessayez',
      )
      return
    }
    setResendSent(true)
  }

  if (status === 'loading') {
    return (
      <AuthFrame>
        <AuthPanel title="Vérification…">
          <div className="flex justify-center py-2">
            <Spinner />
          </div>
        </AuthPanel>
      </AuthFrame>
    )
  }

  const home = (
    <Button asChild size="lg" fullWidth>
      <Link to={ROUTES.home}>Retour à l&apos;accueil</Link>
    </Button>
  )
  const resend =
    user &&
    (resendSent ? (
      <p className="text-success-foreground bg-success/15 flex items-center justify-center gap-2 rounded-control px-3 py-2 text-sm font-medium">
        <CheckCircle2Icon aria-hidden className="size-4" />
        Nouvel email envoyé
      </p>
    ) : (
      <Button
        variant="secondary"
        ghost
        size="lg"
        fullWidth
        onClick={onResend}
        loading={resending}
      >
        <RefreshCwIcon />
        Renvoyer
      </Button>
    ))

  if (status === 'success') {
    return (
      <AuthFrame>
        <AuthPanel>
          <StatusIcon tone="success">
            <CheckCircle2Icon />
          </StatusIcon>
          <h1 className="font-heading text-center text-lg font-semibold">
            Email vérifié
          </h1>
          <Button
            size="lg"
            fullWidth
            onClick={() => {
              // The guard's cached answer still says « not verified ».
              forgetCurrentUser()
              void navigate({ to: nextPage() })
            }}
          >
            Continuer
          </Button>
        </AuthPanel>
      </AuthFrame>
    )
  }

  if (status === 'signIn') {
    return <SignInFirst signedIn={!!user} onSignOut={() => void signOut()} />
  }

  if (status === 'error') {
    return (
      <AuthFrame>
        <AuthPanel>
          <ErrorScreen kind="link" heading="h1" className="p-0" />
          {resend}
          {home}
        </AuthPanel>
      </AuthFrame>
    )
  }

  if (waiting) {
    // The owner's « A · Enveloppe » (#567): the address, a quiet wait, one
    // way to send the link again, and a way out for a mistyped address.
    return (
      <AuthFrame>
        <AuthPanel>
          <StatusIcon tone="primary" size="lg">
            <MailIcon />
          </StatusIcon>
          <h1 className="font-heading text-center text-lg font-semibold">
            Vérifiez votre email
          </h1>
          <p className="bg-muted/60 mx-auto w-fit max-w-full truncate rounded-full px-3 py-1 text-sm font-medium">
            {user.email}
          </p>
          <Waiting />
          {resend}
        </AuthPanel>
        <AuthFooter>
          <Button
            type="button"
            variant="secondary"
            link
            size="xs"
            onClick={() => void signOut()}
          >
            Se déconnecter
          </Button>
        </AuthFooter>
      </AuthFrame>
    )
  }

  return (
    <AuthFrame>
      <AuthPanel>
        <StatusIcon tone="primary">
          <MailIcon />
        </StatusIcon>
        <h1 className="font-heading text-center text-lg font-semibold">
          Vérifiez votre email
        </h1>
        <p className="text-muted-foreground text-center text-sm text-balance">
          Ouvrez le lien reçu (pensez aux spams).
        </p>
        {resend}
        {home}
      </AuthPanel>
    </AuthFrame>
  )
}

/**
 * The link was opened where nobody is signed in to its account (#1747): it
 * is kept, and counts right after signing in.
 */
function SignInFirst({
  signedIn,
  onSignOut,
}: {
  signedIn: boolean
  onSignOut: () => void
}) {
  return (
    <AuthFrame>
      <AuthPanel>
        <StatusIcon tone="primary">
          <LogInIcon />
        </StatusIcon>
        <h1 className="font-heading text-center text-lg font-semibold">
          Connectez-vous pour confirmer
        </h1>
        <p className="text-muted-foreground text-center text-sm text-balance">
          {signedIn
            ? 'Ce lien est celui d’un autre compte.'
            : 'Votre adresse sera confirmée juste après.'}
        </p>
        {signedIn ? (
          <Button size="lg" fullWidth onClick={onSignOut}>
            Changer de compte
          </Button>
        ) : (
          <Button asChild size="lg" fullWidth>
            <Link to={ROUTES.auth}>Se connecter</Link>
          </Button>
        )}
      </AuthPanel>
    </AuthFrame>
  )
}

/** The page's state at a glance: a round icon above the title. */
function StatusIcon({
  tone,
  size = 'md',
  children,
}: {
  tone: 'primary' | 'success' | 'danger'
  size?: 'md' | 'lg'
  children: ReactNode
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'mx-auto grid place-items-center rounded-full',
        size === 'md' ? 'size-12 [&_svg]:size-6' : 'size-14 [&_svg]:size-7',
        tone === 'primary' && 'bg-primary/10 text-primary',
        tone === 'success' && 'bg-success/20 text-success-foreground',
        tone === 'danger' && 'bg-destructive/10 text-destructive',
      )}
    >
      {children}
    </span>
  )
}

/** Three soft dots: the page is waiting for the link, nothing to do here. */
function Waiting() {
  return (
    <p
      role="status"
      className="text-muted-foreground flex items-center justify-center gap-1.5 text-sm"
    >
      <span aria-hidden className="flex gap-1.5">
        <span className="bg-primary size-1.5 animate-pulse rounded-full motion-reduce:animate-none" />
        <span className="bg-primary size-1.5 animate-pulse rounded-full [animation-delay:200ms] motion-reduce:animate-none" />
        <span className="bg-primary size-1.5 animate-pulse rounded-full [animation-delay:400ms] motion-reduce:animate-none" />
      </span>
      <span className="ml-1">En attente</span>
    </p>
  )
}
