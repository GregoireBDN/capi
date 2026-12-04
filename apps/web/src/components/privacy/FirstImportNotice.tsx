import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  useIsMobile,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ShieldCheckIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { profileControllerMarkPrivacyNoticeSeen } from '#/api'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'
import { PrivacyFactRows } from './PrivacyNotice'

/**
 * « Avant d'importer » (#670): the testers' notice of Réglages › Vos données
 * ici (#552) in a few words each (« Tout lire » opens the full one), once, before a friend's first import. « J'ai compris » dates it
 * on the server and continues to the import; closing it otherwise only hides
 * it until the next visit.
 */
export function FirstImportNotice({ onClose }: { onClose: () => void }) {
  const isMobile = useIsMobile()
  const { refresh } = useAuth()
  const [pending, setPending] = useState(false)

  const understood = async () => {
    setPending(true)
    const res = await profileControllerMarkPrivacyNoticeSeen({
      throwOnError: false,
    })
    setPending(false)
    if (res.error) {
      toast.error('Non enregistré : il reviendra la prochaine fois.')
    } else {
      await refresh()
    }
    onClose()
  }

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <SheetContent
        side={isMobile ? 'bottom' : 'center'}
        showCloseButton={false}
        className="data-[side=bottom]:max-h-[calc(100svh-2rem)] data-[side=bottom]:overflow-y-auto"
      >
        <div className="flex flex-col gap-4 px-4 pt-6 pb-5">
          <div className="flex flex-col items-center gap-2 text-center">
            <span
              aria-hidden
              className="bg-success/12 text-success flex size-12 items-center justify-center rounded-full [&_svg]:size-6"
            >
              <ShieldCheckIcon />
            </span>
            <SheetTitle className="font-heading text-xl font-semibold tracking-tight">
              Avant d’importer
            </SheetTitle>
            <SheetDescription className="sr-only">
              Où vont vos données et qui peut les lire.
            </SheetDescription>
          </div>
          <PrivacyFactRows brief />
          <Link
            to={ROUTES.settingsPrivacy}
            className="text-primary touch-hitbox -mt-1 self-center text-sm font-medium"
          >
            Tout lire
          </Link>
          {/* Kept in reach while the six answers scroll under it. */}
          <div className="from-popover via-popover sticky bottom-0 -mx-4 -mb-5 bg-linear-to-t to-transparent px-4 pt-4 pb-5">
            <Button
              size="lg"
              className="w-full"
              disabled={pending}
              onClick={() => void understood()}
            >
              J’ai compris
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
