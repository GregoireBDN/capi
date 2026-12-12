import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronRightIcon, FileUpIcon, LandmarkIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button } from '@capi/ui'
import { useState } from 'react'
import { ModulesChoice } from '#/components/welcome'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/bienvenue')({
  head: () => ({ meta: [{ title: 'Bienvenue · Capi' }] }),
  component: WelcomePage,
})

/**
 * The first screen after an invitation sign-up: « De quoi as-tu besoin ? »
 * switches the modules chosen on (#985), then two ways to start (a first
 * account, a first statement) and « Plus tard » (#546).
 */
function WelcomePage() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const name = (user ?? guardUser).name
  const [step, setStep] = useState<'modules' | 'start'>('modules')

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-5 py-6">
      <div className="space-y-1 text-center">
        <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance">
          Bienvenue, {name}
        </h1>
        <p className="text-muted-foreground text-sm">
          {step === 'modules'
            ? 'De quoi as-tu besoin\u00a0?'
            : 'Deux minutes pour commencer.'}
        </p>
      </div>
      {step === 'modules' ? (
        <ModulesChoice onDone={() => setStep('start')} />
      ) : (
        <>
          <ul className="glass-card rounded-card overflow-hidden py-1">
            <Step
              to={ROUTES.accounts}
              icon={LandmarkIcon}
              title="Ajouter un compte"
              hint="Courant, livret, PEA…"
            />
            <Step
              to={ROUTES.import}
              icon={FileUpIcon}
              title="Importer un relevé"
              hint="Le CSV de votre banque"
            />
          </ul>
          <Button asChild variant="secondary" ghost size="lg" fullWidth>
            <Link to={ROUTES.dashboard}>Plus tard</Link>
          </Button>
        </>
      )}
    </div>
  )
}

function Step({
  to,
  icon: Icon,
  title,
  hint,
}: {
  to: string
  icon: LucideIcon
  title: string
  hint: string
}) {
  return (
    <li>
      <Link
        to={to}
        className="hover:bg-muted/50 flex min-h-16 items-center gap-3 px-3 py-2"
      >
        <span
          aria-hidden
          className="bg-primary/12 text-primary grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-5"
        >
          <Icon />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          <span className="text-muted-foreground block text-sm">{hint}</span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4"
        />
      </Link>
    </li>
  )
}
