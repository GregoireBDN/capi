import { CheckIcon, Undo2Icon } from 'lucide-react'
import { Button } from '@capi/ui'
import { PictureView } from './PictureView'
import type { Stroke } from './picture-strokes'

/** « Cacher une partie »: what the picture still shows and should not. */
export function CoverPage({
  picture,
  strokes,
  onStrokes,
  onDone,
}: {
  picture: HTMLCanvasElement
  strokes: readonly Stroke[]
  onStrokes: (strokes: readonly Stroke[]) => void
  onDone: () => void
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="grid min-h-0 flex-1 place-items-center">
        <PictureView
          picture={picture}
          strokes={strokes}
          onStroke={(stroke) => onStrokes([...strokes, stroke])}
          className="max-h-[min(24rem,52svh)] max-w-full"
        />
      </div>
      <div className="flex shrink-0 gap-2">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="flex-1 whitespace-nowrap max-[360px]:px-3"
          disabled={strokes.length === 0}
          iconStart={<Undo2Icon />}
          onClick={() => onStrokes(strokes.slice(0, -1))}
        >
          Annuler
        </Button>
        <Button
          type="button"
          size="lg"
          className="flex-1 whitespace-nowrap max-[360px]:px-3"
          iconStart={<CheckIcon />}
          onClick={onDone}
        >
          C’est bon
        </Button>
      </div>
    </div>
  )
}
