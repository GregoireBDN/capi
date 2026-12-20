import { Button, Sheet, SheetContent, Slider, useIsMobile } from '@capi/ui'
import { ZoomInIcon, ZoomOutIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { PointerEvent, WheelEvent } from 'react'
import {
  editorSide,
  EditorHeader,
  FORM_SHEET_SCREEN,
} from '#/components/sheets'
import { cropOf, croppedJpeg } from './contact-photo'

const MAX_ZOOM = 4
/** Side of the square shown, in CSS pixels. */
const VIEW = 272

interface View {
  zoom: number
  offsetX: number
  offsetY: number
}

/**
 * Cuts a square out of a picked picture (#1227): the picture moves under a
 * round window with a finger (two to zoom) or the slider, « ✓ » keeps the
 * square as a small JPEG.
 */
export function PhotoCropSheet({
  picture,
  onClose,
  onDone,
}: {
  picture: HTMLImageElement | null
  onClose: () => void
  onDone: (jpeg: string) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={picture !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side={editorSide(isMobile)} className={FORM_SHEET_SCREEN}>
        {picture && (
          <Cropper key={picture.src} picture={picture} onDone={onDone} />
        )}
      </SheetContent>
    </Sheet>
  )
}

function Cropper({
  picture,
  onDone,
}: {
  picture: HTMLImageElement
  onDone: (jpeg: string) => void
}) {
  const [view, setView] = useState<View>({ zoom: 1, offsetX: 0, offsetY: 0 })
  const crop = cropOf(sizeOf(picture), view)
  const scale = VIEW / crop.size
  const gesture = useCropGesture(picture, { view, setView, scale })
  return (
    <>
      <EditorHeader title="Recadrer" />
      <div className="flex flex-1 flex-col items-center gap-6 px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex-1" />
        <div
          className="relative touch-none overflow-hidden rounded-3xl select-none"
          style={{ width: VIEW, height: VIEW }}
          {...gesture}
        >
          <img
            src={picture.src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute max-w-none"
            style={{
              width: picture.naturalWidth * scale,
              height: picture.naturalHeight * scale,
              left: -crop.x * scale,
              top: -crop.y * scale,
            }}
          />
          {/* The disc it becomes; outside it, the picture dimmed. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_200px_rgb(0_0_0/0.55)] ring-2 ring-white/80"
          />
        </div>
        <div className="flex w-full max-w-[272px] items-center gap-3">
          <ZoomOutIcon className="text-muted-foreground size-4" aria-hidden />
          <Slider
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={[view.zoom]}
            onValueChange={([zoom]) => setView((v) => ({ ...v, zoom }))}
            thumbProps={{ 'aria-label': 'Zoom' }}
          />
          <ZoomInIcon className="text-muted-foreground size-4" aria-hidden />
        </div>
        <div className="flex-1" />
        {/* At the bottom, under the thumb (the owner, 2026-12-20). */}
        <Button
          type="button"
          className="w-full max-w-sm"
          onClick={() => onDone(croppedJpeg(picture, crop))}
        >
          Valider
        </Button>
      </div>
    </>
  )
}

/** One finger moves the picture, two zoom it, the wheel zooms it. */
function useCropGesture(
  picture: HTMLImageElement,
  {
    view,
    setView,
    scale,
  }: {
    view: View
    setView: (update: (view: View) => View) => void
    /** CSS pixels per picture pixel. */
    scale: number
  },
) {
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<number | null>(null)
  const settle = (next: View): View => {
    // Kept inside the picture: the offset the clamped square really has.
    const crop = cropOf(sizeOf(picture), next)
    const size = crop.size
    return {
      zoom: next.zoom,
      offsetX: crop.x - (picture.naturalWidth - size) / 2,
      offsetY: crop.y - (picture.naturalHeight - size) / 2,
    }
  }
  const distance = () => {
    const [a, b] = [...pointers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  return {
    onPointerDown: (event: PointerEvent) => {
      event.currentTarget.setPointerCapture(event.pointerId)
      pointers.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      })
      pinch.current = pointers.current.size === 2 ? distance() : null
    },
    onPointerMove: (event: PointerEvent) => {
      const last = pointers.current.get(event.pointerId)
      if (!last) return
      const now = { x: event.clientX, y: event.clientY }
      pointers.current.set(event.pointerId, now)
      if (pointers.current.size === 2 && pinch.current) {
        const next = distance()
        const ratio = next / pinch.current
        pinch.current = next
        setView((v) =>
          settle({
            ...v,
            zoom: Math.min(MAX_ZOOM, Math.max(1, v.zoom * ratio)),
          }),
        )
        return
      }
      setView((v) =>
        settle({
          ...v,
          offsetX: v.offsetX - (now.x - last.x) / scale,
          offsetY: v.offsetY - (now.y - last.y) / scale,
        }),
      )
    },
    onPointerUp: (event: PointerEvent) => {
      pointers.current.delete(event.pointerId)
      pinch.current = null
    },
    onPointerCancel: (event: PointerEvent) => {
      pointers.current.delete(event.pointerId)
      pinch.current = null
    },
    onWheel: (event: WheelEvent) => {
      const zoom = Math.min(
        MAX_ZOOM,
        Math.max(1, view.zoom * (event.deltaY < 0 ? 1.08 : 1 / 1.08)),
      )
      setView((v) => settle({ ...v, zoom }))
    },
  }
}

function sizeOf(picture: HTMLImageElement) {
  return { width: picture.naturalWidth, height: picture.naturalHeight }
}
