import { Button, cn } from '@capi/ui'
import { ArrowRightIcon, CheckIcon, ShareIcon, UserIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { formatCents } from '#/lib/money'
import { ContactAvatar } from './ContactAvatar'
import { OWE_TONE, OWED_TONE } from './DebtArrows'
import { drawRecap, shareFile } from './recap-image'
import type { RecapPicture } from './recap-image'

/** « Décembre 2026 » for today in Paris. */
export function periodOf(now: Date = new Date()): string {
  const text = new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Paris',
  }).format(now)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * Who transfers to whom, and the figure (#1178): them → the owner in
 * green, the owner → them in orange, « ✓ » when nothing is left.
 */
export function TransferFigure({
  name,
  netCents,
}: {
  name: string
  netCents: number
}) {
  const theyPay = netCents >= 0
  const me = (
    <span className="bg-primary text-primary-foreground inline-flex size-9 items-center justify-center rounded-full">
      <UserIcon aria-hidden className="size-4.5" />
    </span>
  )
  const them = <ContactAvatar name={name} className="size-9 text-xs" />
  return (
    <div className="flex flex-col items-center gap-2 py-1">
      <span className="sr-only">
        {netCents === 0
          ? 'Rien à virer'
          : theyPay
            ? `${name} vous vire ${formatCents(netCents)}`
            : `Vous virez ${formatCents(-netCents)} à ${name}`}
      </span>
      <div aria-hidden className="flex items-center gap-3">
        {theyPay ? them : me}
        <ArrowRightIcon
          className={cn(
            'size-6',
            netCents === 0
              ? 'text-muted-foreground'
              : theyPay
                ? OWED_TONE
                : OWE_TONE,
          )}
        />
        {theyPay ? me : them}
      </div>
      <p
        aria-hidden
        className={cn(
          'font-figure text-[2.4rem] leading-none whitespace-nowrap',
          netCents === 0
            ? 'text-muted-foreground'
            : theyPay
              ? OWED_TONE
              : OWE_TONE,
        )}
      >
        {netCents === 0 && <CheckIcon className="mr-1 inline size-7" />}
        {formatCents(Math.abs(netCents))}
      </p>
    </div>
  )
}

/**
 * « Envoyer en image »: the picture is drawn as soon as the recap changes,
 * so a tap opens the share sheet at once (Safari shares only right after a
 * tap).
 */
export function ShareRecapButton({ picture }: { picture: RecapPicture }) {
  const [file, setFile] = useState<File | null>(null)
  const { recap, name, period } = picture
  useEffect(() => {
    let live = true
    setFile(null)
    const timer = setTimeout(() => {
      drawRecap({ recap, name, period })
        .then((blob) => {
          if (live) setFile(imageFile(blob, name))
        })
        .catch(() => {
          if (live) setFile(null)
        })
    }, 150)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [recap, name, period])
  return (
    <Button
      type="button"
      className="w-full"
      iconStart={<ShareIcon />}
      loading={file === null}
      onClick={() => {
        if (file) {
          shareFile(file).catch(() =>
            toast.error('L’image n’a pas pu être partagée'),
          )
        }
      }}
    >
      Envoyer en image
    </Button>
  )
}

function imageFile(blob: Blob, name: string): File {
  const safe = name.normalize('NFKD').replace(/[^\w-]+/g, '-')
  return new File([blob], `virement-${safe}.png`, { type: 'image/png' })
}
