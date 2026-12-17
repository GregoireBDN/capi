import { Button, cn } from '@capi/ui'
import { CheckIcon, ShareIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { formatCents } from '#/lib/money'
import { OWE_TONE, OWED_TONE } from './DebtArrows'
import { drawRecap, shareFiles } from './recap-image'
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
 * The sum of the blocks (#1178): who transfers to whom and the figure, in
 * the blocks' right-hand column, green when they pay, orange when the
 * owner does, « ✓ » when nothing is left.
 */
export function TransferFigure({
  name,
  netCents,
}: {
  name: string
  netCents: number
}) {
  const tone =
    netCents === 0
      ? 'text-muted-foreground'
      : netCents > 0
        ? OWED_TONE
        : OWE_TONE
  return (
    <div className="flex min-h-16 items-center gap-2 px-3">
      <span className="flex w-[28px] shrink-0 justify-center">
        {netCents === 0 && <CheckIcon aria-hidden className="size-4" />}
      </span>
      <span className="min-w-0 flex-1 text-sm leading-tight font-semibold">
        {netCents === 0
          ? 'Rien à virer'
          : netCents > 0
            ? `${name} vous vire`
            : `Vous virez à ${name}`}
      </span>
      <span
        className={cn(
          'font-figure text-[1.8rem] leading-none whitespace-nowrap',
          tone,
        )}
      >
        {formatCents(Math.abs(netCents))}
      </span>
    </div>
  )
}

/**
 * « Envoyer en image »: the picture is drawn as soon as the recap changes,
 * so a tap opens the share sheet at once (Safari shares only right after a
 * tap).
 */
export function ShareRecapButton({ picture }: { picture: RecapPicture }) {
  const [files, setFiles] = useState<File[] | null>(null)
  const { recap, name, period, fit } = picture
  useEffect(() => {
    let live = true
    setFiles(null)
    const timer = setTimeout(() => {
      drawRecap({ recap, name, period, ...(fit ? { fit } : {}) })
        .then((blobs) => {
          if (live) setFiles(imageFiles(blobs, name))
        })
        .catch(() => {
          if (live) setFiles(null)
        })
    }, 150)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [recap, name, period, fit])
  return (
    <Button
      type="button"
      className="w-full"
      iconStart={<ShareIcon />}
      loading={files === null}
      onClick={() => {
        if (files) {
          shareFiles(files).catch(() =>
            toast.error('L’image n’a pas pu être partagée'),
          )
        }
      }}
    >
      Envoyer en image
    </Button>
  )
}

function imageFiles(blobs: Blob[], name: string): File[] {
  const safe = name.normalize('NFKD').replace(/[^\w-]+/g, '-')
  return blobs.map(
    (blob, i) =>
      new File(
        [blob],
        `virement-${safe}${blobs.length > 1 ? `-${i + 1}` : ''}.png`,
        { type: 'image/png' },
      ),
  )
}
