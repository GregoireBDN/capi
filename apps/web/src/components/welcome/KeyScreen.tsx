import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronLeftIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CapiWordmark } from '#/components/brand'
import { dataKeyQuery } from '#/components/data-key'
import { ROUTES } from '#/lib/routes'
import { KeyStep } from './KeyStep'

/**
 * The « Code anti-oubli » from Réglages › Sécurité (the owner, 2026-12-31:
 * a panel over the app was « pas ouf », the code belongs to the sign-up):
 * the welcome's own last screen, alone and in its blue, with a way back in
 * place of « Passer ». Whoever skipped it at sign-up makes the code here;
 * a kept one is replaced here. Capi never opens it by itself.
 */
export function KeyScreen({ email }: { email: string }) {
  const navigate = useNavigate()
  const dataKey = useQuery(dataKeyQuery).data
  // Read once: the code just typed back is not « replaced » on its way out.
  const [kept] = useState(dataKey?.recoveryKey === 'confirmed')
  // Closed data has no code to make: Réglages › Sécurité opens it first.
  const closed = dataKey !== undefined && !dataKey.unlocked
  useEffect(() => {
    if (closed) void navigate({ to: ROUTES.settingsSecurity, replace: true })
  }, [closed, navigate])
  return (
    <div className="welcome relative isolate flex flex-1 flex-col">
      <div aria-hidden className="welcome-backdrop" data-blue="" />
      <div className="welcome-blue flex flex-1 flex-col">
        <header className="grid min-h-12 grid-cols-[1fr_auto_1fr] items-center gap-3">
          <Button
            asChild
            variant="secondary"
            iconOnly
            size="lg"
            className="justify-self-start"
          >
            <Link to={ROUTES.settingsSecurity} aria-label="Retour">
              <ChevronLeftIcon />
            </Link>
          </Button>
          <CapiWordmark className="h-6" />
        </header>
        <div className="welcome-rise mx-auto flex w-full max-w-md flex-1 flex-col gap-4 pt-[6vh] max-[359px]:gap-2.5 max-[359px]:pt-2 sm:justify-center sm:gap-5 sm:pt-0">
          {dataKey?.unlocked && (
            <KeyStep
              email={email}
              replaces={kept}
              onDone={() => void navigate({ to: ROUTES.settingsSecurity })}
            />
          )}
        </div>
      </div>
    </div>
  )
}
