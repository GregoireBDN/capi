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
    <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="grid min-h-0 flex-1 place-items-center">
        <PictureView
          picture={picture}
          strokes={strokes}
          onStroke={(stroke) => onStrokes([...strokes, stroke])}
          className="max-h-[calc(100svh-10rem)] max-w-full rounded-3xl"
        />
      </div>
      <div className="mx-auto flex w-full max-w-xl shrink-0 gap-2">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="flex-1 min-w-0 whitespace-nowrap max-[360px]:px-2 max-[360px]:text-sm"
          disabled={strokes.length === 0}
          iconStart={<Undo2Icon />}
          onClick={() => onStrokes(strokes.slice(0, -1))}
        >
          Annuler
        </Button>
        <Button
          type="button"
          size="lg"
          className="flex-1 min-w-0 whitespace-nowrap max-[360px]:px-2 max-[360px]:text-sm"
          iconStart={<CheckIcon />}
          onClick={onDone}
        >
          C’est bon
        </Button>
      </div>
    </div>
  )
}
