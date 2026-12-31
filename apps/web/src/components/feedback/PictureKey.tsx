import { EyeOffIcon, ImageOffIcon } from 'lucide-react'
import { cn, Skeleton } from '@capi/ui'
import { PictureView } from './PictureView'
import type { Stroke } from './picture-strokes'
import type { PagePicture } from './use-page-picture'

/**
 * The picture, a key to cover more of it. The screen shrinks into it
 * (`data-feedback-shot`, `screen-to-picture.ts`), so it has its shape.
 */
export function PictureKey({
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
  const frame = {
    'data-feedback-shot': '',
    className: cn(
      'relative rounded-3xl',
      wide ? 'w-full' : 'w-[42%] max-w-52 shrink-0',
    ),
    style: { aspectRatio: `${window.innerWidth} / ${window.innerHeight}` },
  }
  if (picture === undefined) return <Skeleton {...frame} />
  if (picture === null)
    return (
      <div
        {...frame}
        className={cn(
          frame.className,
          'card-surface text-muted-foreground flex flex-col items-center justify-center gap-1.5 p-2 text-center text-xs',
        )}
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
      {...frame}
      className={cn(
        frame.className,
        'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
      )}
    >
      <PictureView
        picture={picture}
        strokes={strokes}
        className="size-full rounded-3xl"
      />
      <span className="bg-card shadow-glass-sm absolute inset-x-1.5 bottom-2.5 mx-auto flex max-w-28 items-center justify-center gap-1 rounded-full py-1.5 text-xs font-semibold [&_svg]:size-4">
        <EyeOffIcon aria-hidden />
        Cacher
      </span>
    </button>
  )
}
