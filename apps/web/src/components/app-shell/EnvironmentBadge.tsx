import { cn } from '@capi/ui'
import { FlaskConicalIcon, LaptopIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppEnvironment } from '#/lib/app-environment'

/**
 * The classes of a bar painted in its environment's colour (#454, #581, the
 * owner's « C · Chantier »): staging yellow (`env-banner`), local violet and
 * hatched (`env-banner-local`), production none. Used by the app header, the
 * top of the phone sheet and the sidebar's top.
 */
export function environmentBanner(environment: AppEnvironment): string {
  if (environment === 'staging') return 'env-banner'
  if (environment === 'local') return 'env-banner env-banner-local'
  return ''
}

/**
 * `environmentBanner` on phones only: the app header's own colour there;
 * from md up the header sits in the page's panel and the chrome surface
 * around it carries the colour (#932).
 */
export function phoneEnvironmentBanner(environment: AppEnvironment): string {
  if (environment === 'staging') return 'max-md:env-banner'
  if (environment === 'local')
    return 'max-md:env-banner max-md:env-banner-local'
  return ''
}

/** Whether the wordmark sits on a coloured bar (`CapiWordmark` `onBanner`). */
export function onEnvironmentBanner(environment: AppEnvironment): boolean {
  return environment !== 'production'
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
