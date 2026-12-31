import { Button, cn } from '@capi/ui'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { installsTheApp } from './invitation-link'
import { QrCode } from './QrCode'

/**
 * The page behind a link the owner shares (#1693), his « exactement ça qu'il
 * faut pour le lien » (2026-12-29): the friend's first name in big, one
 * sentence signed by who invites, Capi on a phone, then what to do. One
 * screen on a phone; two columns on a computer, where the app is installed
 * by scanning a code.
 */
export function SharedInvitation({
  invitation,
  onCreate,
}: {
  invitation: InvitationPreviewDto
  onCreate: () => void
}) {
  const install = installsTheApp(invitation) ? invitation.installUrl : null
  return (
    <main className="bg-card grid flex-1 grid-rows-[auto_minmax(5rem,1fr)_auto] justify-items-center gap-y-4 px-4 pt-7 pb-5 lg:grid-cols-[minmax(0,26rem)_auto] lg:grid-rows-[1fr_auto_auto_1fr] lg:justify-center lg:gap-x-24 lg:gap-y-7 lg:px-10">
      <header className="flex w-full max-w-sm flex-col items-center text-center lg:row-start-2 lg:items-start lg:self-end lg:text-left">
        <p className="text-primary text-lg font-semibold">Invitation</p>
        <h1
          className={cn(
            'font-heading line-clamp-2 leading-tight font-bold tracking-tight',
            invitation.name.length > 12
              ? 'text-2xl lg:text-4xl'
              : 'text-4xl lg:text-6xl',
          )}
        >
          {invitation.name}
        </h1>
        <p className="text-muted-foreground mt-1.5 text-balance lg:mt-3 lg:text-lg">
          J’aimerais ton avis sur mon app.
        </p>
        {invitation.invitedBy && (
          <p className="font-semibold lg:text-lg">{invitation.invitedBy}</p>
        )}
      </header>
      <div className="relative w-full overflow-hidden [mask-image:linear-gradient(#000_88%,transparent)] lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:flex lg:w-auto lg:items-center lg:overflow-visible lg:[mask-image:none]">
        <img
          src="/invitation/telephone.webp"
          alt="Capi : il te reste 640 € jusqu’à la fin du mois"
          width={860}
          height={1502}
          className="animate-in fade-in slide-in-from-bottom-10 absolute inset-x-0 top-0 mx-auto h-auto w-[min(70vw,17rem)] duration-700 ease-out motion-reduce:animate-none lg:static lg:h-[min(84svh,44rem)] lg:w-auto"
        />
      </div>
      <div className="flex w-full max-w-sm flex-col gap-2.5 lg:row-start-3 lg:gap-6 lg:self-start">
        {install && <InstallTheApp url={install} />}
        <Button
          size="xl"
          fullWidth
          variant={install ? 'secondary' : 'primary'}
          onClick={onCreate}
        >
          {install ? '2. Créer mon compte' : 'Créer mon compte'}
        </Button>
        {/* Nothing to tap: the email of an invitation says the same. */}
        {invitation.installUrl === null && (
          <p className="bg-primary/5 text-muted-foreground rounded-control py-2.5 text-center text-sm">
            L’app iPhone arrive bientôt
          </p>
        )}
      </div>
    </main>
  )
}

/** A button on a phone; on a computer, the code its iPhone scans. */
function InstallTheApp({ url }: { url: string }) {
  const link = { href: url, target: '_blank', rel: 'noreferrer' }
  return (
    <>
      <Button asChild size="xl" fullWidth className="lg:hidden">
        <a {...link}>1. Installer l’app</a>
      </Button>
      <a
        {...link}
        className="focus-visible:ring-ring hidden items-center gap-5 rounded-card outline-none focus-visible:ring-2 lg:flex"
      >
        <span className="rounded-card shadow-glass-md bg-white p-3">
          <QrCode text={url} className="size-32" />
        </span>
        <span>
          <span className="block text-lg font-semibold">
            1. Installer l’app
          </span>
          <span className="text-muted-foreground block">
            Scanne avec ton iPhone
          </span>
        </span>
      </a>
    </>
  )
}
