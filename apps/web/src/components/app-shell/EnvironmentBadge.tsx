import { cn } from '@capi/ui'
import { FlaskConicalIcon, LaptopIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppEnvironment } from '#/lib/app-environment'
import { buildTime, formatBuildTime } from '#/lib/pwa/build-time'

/**
 * The thin strip across the top of the app naming the environment (the
 * owner, 2026-12-11, #932, « A · Ruban dégradé »: rather than painting the
 * whole header and column): the colours and icon of the mark beside the name
 * (`EnvironmentBadge`), a shade darker so the white words read (≥ 4.5:1),
 * « STAGING » in emerald, « DÉVELOPPEMENT » in violet; nothing on
 * production. Its height is `--env-strip` (`routes/_app.tsx`), which the
 * fixed column reads.
 *
 * After the name, the time the running version was built (the owner,
 * 2026-12-11): on his phone he sees at once whether it is the last deploy.
 * Production builds only, so `pnpm dev` shows the name alone.
 */
export function EnvironmentStrip({
  environment,
  builtAt = buildTime(),
}: {
  environment: AppEnvironment
  /** The build's time (ISO); read from the build when not given. */
  builtAt?: string | null
}) {
  if (environment === 'production') return null
  const staging = environment === 'staging'
  const Icon = staging ? FlaskConicalIcon : LaptopIcon
  const version = formatBuildTime(builtAt)
  return (
    <div
      data-env-strip
      data-environment={environment}
      className={cn(
        // Sticky and opaque at the top: iOS 26's installed app then paints
        // its status bar in this colour instead of blurring the strip
        // (`AppHeader`, docs/domain/web-surfaces.md).
        'sticky top-0 z-30 flex h-(--env-strip) shrink-0 items-center justify-center gap-1.5 text-[0.62rem] font-bold tracking-[0.08em] text-white uppercase select-none',
        'shadow-[inset_0_1px_0_rgb(255_255_255/30%),0_4px_12px_-6px_var(--strip-shadow)]',
        staging
          ? 'bg-[#047857] bg-[linear-gradient(90deg,#047857,#0f766e)] [--strip-shadow:rgb(13_148_136/45%)]'
          : 'bg-[#7c3aed] bg-[linear-gradient(90deg,#7c3aed,#5b21b6)] [--strip-shadow:rgb(109_40_217/45%)]',
      )}
    >
      <Icon aria-hidden className="size-3" strokeWidth={2.4} />
      {staging ? 'Staging' : 'Développement'}
      {version ? (
        <time
          data-build-time
          dateTime={builtAt ?? undefined}
          className="font-semibold tabular-nums opacity-85"
        >
          <span aria-hidden>· </span>
          <span className="sr-only">version du </span>
          {version}
        </time>
      ) : null}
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
