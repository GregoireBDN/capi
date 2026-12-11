import { cn } from '@capi/ui'
import { FlaskConicalIcon, LaptopIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppEnvironment } from '#/lib/app-environment'

/**
 * The thin strip across the top of the app naming the environment (the
 * owner, 2026-12-11, #932: rather than painting the whole header and column):
 * « Développement » in hatched violet on a local server (`env-banner-local`,
 * #581), « Staging » in yellow (`env-banner`, #454), nothing on production.
 * The coloured mark stays beside the name (`EnvironmentBadge`). Its height
 * is `--env-strip` (`routes/_app.tsx`), which the fixed column reads.
 */
export function EnvironmentStrip({
  environment,
}: {
  environment: AppEnvironment
}) {
  if (environment === 'production') return null
  return (
    <div
      data-env-strip
      data-environment={environment}
      className={cn(
        'env-banner relative z-30 flex h-(--env-strip) shrink-0 items-center justify-center text-xs font-semibold tracking-wide select-none',
        environment === 'local' && 'env-banner-local',
      )}
    >
      {environment === 'local' ? 'Développement' : 'Staging'}
    </div>
  )
}

const DISC =
  'grid size-7 shrink-0 place-items-center rounded-full text-white shadow-[0_4px_12px_-4px_var(--disc-shadow),inset_0_1px_0_rgb(255_255_255/35%)]'

/**
 * The environment's mark beside the app's name (#454, #581), in the header,
 * the phone sheet and the sign-in pages. The colour tells at a glance; the
 * word is there for screen readers and as a tooltip.
 *
 * - local: a laptop in a round violet disc; its tooltip names the port, to
 *   tell two local servers apart (read in the browser, no request).
 * - staging: a flask in a round emerald disc (the owner's « 3 · Émeraude »,
 *   #504).
 * - production: nothing, just « Capi » (the owner, #581: production is the
 *   main one, it needs no mark).
 */
export function EnvironmentBadge({
  environment,
  className,
}: {
  environment: AppEnvironment
  className?: string
}) {
  if (environment === 'production') return null
  if (environment === 'staging') {
    return (
      <span
        data-testid="environment-badge"
        data-environment="staging"
        title="Staging"
        className={cn(
          DISC,
          'bg-[linear-gradient(135deg,#34d399,#0d9488)] [--disc-shadow:rgb(13_148_136/70%)]',
          className,
        )}
      >
        <FlaskConicalIcon
          aria-hidden
          className="size-[0.8rem]"
          strokeWidth={2.4}
        />
        <span className="sr-only">Staging</span>
      </span>
    )
  }
  return <LocalBadge className={className} />
}

function LocalBadge({ className }: { className?: string }) {
  // The port is the browser's: known after hydration only.
  const [port, setPort] = useState<string | null>(null)
  useEffect(() => {
    setPort(window.location.port || null)
  }, [])
  return (
    <span
      data-testid="environment-badge"
      data-environment="local"
      title={port ? `Local · port ${port}` : 'Local'}
      className={cn(
        DISC,
        'bg-[linear-gradient(135deg,#a78bfa,#6d28d9)] [--disc-shadow:rgb(109_40_217/70%)]',
        className,
      )}
    >
      <LaptopIcon aria-hidden className="size-[0.8rem]" strokeWidth={2.4} />
      <span className="sr-only">Local</span>
    </span>
  )
}
