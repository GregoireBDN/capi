import { Button, Skeleton } from '@capi/ui'
import { ShareIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { shortDay } from './format'
import { drawRecap, shareFiles } from './recap-image'
import type { RecapPicture } from './recap-image'
import type { TransferRecap } from './transfer-recap'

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
 * The recap's pictures, drawn as soon as it changes, so a tap opens the
 * share sheet at once (Safari shares only right after a tap); null while
 * drawing.
 */
export function useRecapFiles(picture: RecapPicture): File[] | null {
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
  return files
}

/** The pictures as the person will get them, one under the other. */
export function RecapPreview({ files }: { files: File[] | null }) {
  const [urls, setUrls] = useState<string[]>([])
  useEffect(() => {
    let live = true
    setUrls([])
    // data: URLs: the CSP lets images come from data:, never blob:.
    void Promise.all((files ?? []).map(dataUrl)).then((next) => {
      if (live) setUrls(next)
    })
    return () => {
      live = false
    }
  }, [files])
  if (files === null || urls.length === 0) {
    return <Skeleton className="aspect-[3/4] w-full rounded-2xl" />
  }
  return (
    <div className="space-y-2">
      {urls.map((url, index) => (
        <img
          key={index}
          src={url}
          alt={`L’image envoyée${urls.length > 1 ? `, ${index + 1} sur ${urls.length}` : ''}`}
          className="mx-auto max-h-[45svh] w-auto rounded-2xl shadow-md"
        />
      ))}
    </div>
  )
}

function dataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('read'))
    reader.readAsDataURL(file)
  })
}

/** « Partager l’image »: the phone's share sheet (or a download). */
export function ShareFilesButton({ files }: { files: File[] | null }) {
  return (
    <Button
      type="button"
      size="xl"
      className="w-full rounded-2xl text-base font-semibold"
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
      Partager l’image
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

/**
 * The end of the refund (#1213, the owner, 2026-12-19: « on scrolle tout
 * le récapitulatif, on a partager l'image et l'image en dessous »): the
 * picture is what the screen above shows, the month with what was left
 * before it, « Partager l'image » first, then the picture itself.
 */
export function SharePicture({
  recap,
  name,
}: {
  recap: TransferRecap
  name: string
}) {
  const period = periodOf()
  const picture = useMemo(
    () => ({ recap, name, period }),
    [recap, name, period],
  )
  const files = useRecapFiles(picture)
  return (
    <section aria-label={`L’image pour ${name}`} className="space-y-3">
      <ShareFilesButton files={files} />
      <RecapPreview files={files} />
    </section>
  )
}
