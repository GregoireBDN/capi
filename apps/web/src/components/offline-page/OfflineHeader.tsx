import { Button, cn } from '@capi/ui'
import { ArrowRightIcon, CloudOffIcon } from 'lucide-react'
import { DiscreetToggle } from '#/components/app-nav'
import { CHROME_DISC } from '#/components/app-shell'
import { CapiWordmark } from '#/components/brand'

/**
 * The app's header without a connection (#1295): a crossed-out cloud beside
 * the eye (the owner's « En simple icône », 2026-12-23), in its place the way
 * back into Capi once the server answers again.
 */
export function OfflineHeader({
  hasFigures,
  back,
  onOpen,
}: {
  hasFigures: boolean
  back: boolean
  onOpen: () => void
}) {
  return (
    <header className="bg-background sticky top-0 z-20 flex h-[52px] shrink-0 items-center px-2">
      <span className="flex h-11 shrink-0 items-center px-1">
        <CapiWordmark className="h-[30px] translate-y-[9%]" />
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {back ? (
          <Button type="button" size="sm" onClick={onOpen}>
            Ouvrir
            <ArrowRightIcon aria-hidden />
          </Button>
        ) : (
          <span
            role="img"
            aria-label="Hors ligne"
            title="Hors ligne"
            className={cn(
              CHROME_DISC,
              'text-muted-foreground hover:bg-card active:bg-card grid place-items-center rounded-full [&_svg]:size-[20px]',
            )}
          >
            <CloudOffIcon aria-hidden />
          </span>
        )}
        {hasFigures && <DiscreetToggle />}
      </div>
    </header>
  )
}
