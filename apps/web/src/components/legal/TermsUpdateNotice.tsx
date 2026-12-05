import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  useIsMobile,
} from '@capi/ui'
import { ScrollTextIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { profileControllerAcceptTerms } from '#/api'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'
import { LEGAL_UPDATED_ON } from './controller'

/**
 * « Conditions mises à jour » (#761): shown once to a user whose accepted
 * terms are older than the current ones (`termsToAccept`). « J'accepte »
 * records the new version on the server, so it never comes back on any
 * device; closing it otherwise only hides it until the next visit.
 */
export function TermsUpdateNotice() {
  const isMobile = useIsMobile()
  const { refresh } = useAuth()
  const [open, setOpen] = useState(true)
  const [pending, setPending] = useState(false)

  const accept = async () => {
    setPending(true)
    const res = await profileControllerAcceptTerms({ throwOnError: false })
    setPending(false)
    if (res.error) {
      toast.error('Non enregistré : elles reviendront la prochaine fois.')
    } else {
      await refresh()
    }
    setOpen(false)
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side={isMobile ? 'bottom' : 'center'}
        showCloseButton={false}
      >
        <div className="flex flex-col gap-4 px-4 pt-6 pb-5">
          <div className="flex flex-col items-center gap-2 text-center">
            <span
              aria-hidden
              className="bg-primary/12 text-primary flex size-12 items-center justify-center rounded-full [&_svg]:size-6"
            >
              <ScrollTextIcon />
            </span>
            <SheetTitle className="font-heading text-xl font-semibold tracking-tight">
              Conditions mises à jour
            </SheetTitle>
            <SheetDescription className="text-muted-foreground text-sm">
              Le {LEGAL_UPDATED_ON}
            </SheetDescription>
          </div>
          <a
            href={ROUTES.terms}
            target="_blank"
            rel="noopener"
            className="text-primary touch-hitbox self-center text-sm font-medium"
          >
            Lire
          </a>
          <Button
            size="lg"
            className="w-full"
            disabled={pending}
            onClick={() => void accept()}
          >
            J’accepte
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
