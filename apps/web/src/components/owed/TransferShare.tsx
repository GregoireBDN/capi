import { AnswerFigure, Button } from '@capi/ui'
import { ClockIcon, ShareIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { formatCents } from '#/lib/money'
import { shortCents } from './DebtArrows'
import { shortDay } from './format'
import { drawRecap, shareFiles } from './recap-image'
import type { RecapPicture } from './recap-image'

/**
 * The picture's corner: « Depuis le 2 déc. » when the refund starts at a
 * day (#1213), else « Décembre 2026 » for today in Paris.
 */
export function periodOf(
  from: string | null = null,
  now: Date = new Date(),
): string {
  if (from !== null) return `Depuis le ${shortDay(from)}`
  const text = new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Paris',
  }).format(now)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * The refund's figure (#1213, the owner's « B2 · La phrase »): who owes
 * whom as the big figure, with the ticked charges to come under it.
 */
export function RefundFigure({
  name,
  netCents,
  tickedCents,
  dueOn,
}: {
  name: string
  netCents: number
  tickedCents: number
  /** The last ticked charge's day, `YYYY-MM-DD`. */
  dueOn: string | null
}) {
  return (
    <AnswerFigure
      label={
        netCents === 0
          ? 'Rien à rembourser'
          : netCents > 0
            ? `${name} vous doit`
            : `Vous devez à ${name}`
      }
      value={formatCents(Math.abs(netCents))}
      tone={netCents > 0 ? 'good' : 'neutral'}
    >
      {tickedCents > 0 && dueOn && (
        <p className="text-muted-foreground -mt-2 flex items-center gap-1.5 text-sm">
          <ClockIcon aria-hidden className="size-4 shrink-0" />
          <span>
            dont{' '}
            <span className="tabular-nums">{shortCents(tickedCents)}</span>{' '}
            prévus le {shortDay(dueOn)}
          </span>
        </p>
      )}
    </AnswerFigure>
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
