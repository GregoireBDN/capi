import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { cn } from '@capi/ui'
import { drawCovered } from './picture-strokes'
import type { Stroke } from './picture-strokes'

const share = (at: number, start: number, length: number) =>
  Math.min(1, Math.max(0, (at - start) / length))

function placeOf(event: PointerEvent<HTMLElement>): readonly [number, number] {
  const box = event.currentTarget.getBoundingClientRect()
  return [
    share(event.clientX, box.left, box.width),
    share(event.clientY, box.top, box.height),
  ]
}

/** The picture as it will be sent, what the finger covered included. */
export function PictureView({
  picture,
  strokes,
  onStroke,
  className,
}: {
  picture: HTMLCanvasElement
  strokes: readonly Stroke[]
  /** Given while covering: one pass of the finger. */
  onStroke?: (stroke: Stroke) => void
  className?: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [pass, setPass] = useState<Stroke | null>(null)
  useEffect(() => {
    if (canvas.current)
      drawCovered(canvas.current, picture, pass ? [...strokes, pass] : strokes)
  }, [picture, strokes, pass])

  const covering = onStroke && {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId)
      setPass([placeOf(event)])
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (pass) setPass([...pass, placeOf(event)])
    },
    onPointerUp: () => {
      if (pass) onStroke(pass)
      setPass(null)
    },
    onPointerCancel: () => setPass(null),
  }
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label="La page, montants et noms cachés"
      className={cn(
        'shadow-glass-sm block rounded-2xl select-none',
        onStroke && 'cursor-crosshair touch-none',
        className,
      )}
      {...covering}
    />
  )
}
