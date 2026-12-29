import { EyeOffIcon, ImageOffIcon, SendIcon } from 'lucide-react'
import { useState } from 'react'
import { FEEDBACK_TEXT_MAX } from '@capi/shared/feedback'
import type { PageFeedbackKind } from '@capi/shared/feedback'
import { cn, Skeleton, Textarea } from '@capi/ui'
import { HalfFormSheet } from '#/components/sheets'
import { CoverPage } from './CoverPage'
import { KindChoice } from './KindChoice'
import { PictureView } from './PictureView'
import type { Stroke } from './picture-strokes'
import { useSendFeedback } from './send-feedback'
import type { PagePicture } from './use-page-picture'

/**
 * « Un retour » (#1686): the page as a picture, what it is about, a few
 * words, « Envoyer ». The words go alone when the picture can't be drawn.
 */
export function FeedbackSheet({
  open,
  onClose,
  picture,
}: {
  open: boolean
  onClose: () => void
  picture: PagePicture
}) {
  const [kind, setKind] = useState<PageFeedbackKind>('bug')
  const [text, setText] = useState('')
  const [strokes, setStrokes] = useState<readonly Stroke[]>([])
  const [covering, setCovering] = useState(false)
  const close = () => {
    setCovering(false)
    onClose()
  }
  const send = useSendFeedback(() => {
    setText('')
    close()
  })
  const wide = picture
    ? picture.width > picture.height
    : typeof window !== 'undefined' && window.innerWidth > window.innerHeight

  return (
    <HalfFormSheet
      open={open}
      onClose={close}
      title="Un retour"
      description="La page, montants et noms cachés, avec quelques mots."
      main={{ icon: SendIcon, label: 'Envoyer' }}
      disabled={!text.trim() || picture === undefined}
      loading={send.isPending}
      unsaved={strokes.length > 0}
      onSubmit={() =>
        send.mutate({ kind, text, picture: picture ?? null, strokes })
      }
      page={
        covering && picture
          ? {
              title: 'Cacher une partie',
              onBack: () => setCovering(false),
              content: (
                <CoverPage
                  picture={picture}
                  strokes={strokes}
                  onStrokes={setStrokes}
                  onDone={() => setCovering(false)}
                />
              ),
            }
          : undefined
      }
    >
      <div className={cn('flex items-stretch gap-3', wide && 'flex-col')}>
        <PictureKey
          picture={picture}
          strokes={strokes}
          wide={wide}
          onCover={() => setCovering(true)}
        />
        <KindChoice value={kind} onChange={setKind} inRow={wide} />
      </div>
      <Textarea
        aria-label="Racontez-moi"
        placeholder="Racontez-moi…"
        value={text}
        maxLength={FEEDBACK_TEXT_MAX}
        onChange={(event) => setText(event.target.value)}
        className="bg-card mt-3 min-h-24 resize-none rounded-2xl"
      />
      <p className="text-muted-foreground mt-2 text-center text-xs">
        Montants et noms cachés
      </p>
    </HalfFormSheet>
  )
}

/** The picture, a key to cover more of it. */
function PictureKey({
  picture,
  strokes,
  wide,
  onCover,
}: {
  picture: PagePicture
  strokes: readonly Stroke[]
  wide: boolean
  onCover: () => void
}) {
  const size = wide
    ? 'mx-auto w-60 max-w-full'
    : 'w-[6.4rem] shrink-0 max-[360px]:w-[5.2rem]'
  const shape = {
    aspectRatio:
      typeof window === 'undefined'
        ? undefined
        : `${window.innerWidth} / ${window.innerHeight}`,
  }
  if (picture === undefined)
    return <Skeleton className={cn('rounded-2xl', size)} style={shape} />
  if (picture === null)
    return (
      <div
        className={cn(
          'card-surface text-muted-foreground flex flex-col items-center justify-center gap-1.5 rounded-2xl p-2 text-center text-xs',
          size,
        )}
        style={shape}
      >
        <ImageOffIcon aria-hidden className="size-5" />
        Sans image
      </div>
    )
  return (
    <button
      type="button"
      aria-label="Cacher une partie de l’image"
      onClick={onCover}
      className={cn(
        'focus-visible:ring-ring/50 relative rounded-2xl outline-none focus-visible:ring-[3px]',
        size,
      )}
    >
      <PictureView picture={picture} strokes={strokes} className="w-full" />
      <span className="bg-card shadow-glass-sm absolute inset-x-1.5 bottom-1.5 mx-auto flex max-w-28 items-center justify-center gap-1 rounded-full py-1 text-[0.68rem] font-semibold [&_svg]:size-3.5">
        <EyeOffIcon aria-hidden />
        Cacher
      </span>
    </button>
  )
}
