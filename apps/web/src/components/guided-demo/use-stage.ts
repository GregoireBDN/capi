import { DEMO_TIGHT, DEMO_WIDTHS } from '@capi/shared/guided-demo'
import type { DemoDevice } from '@capi/shared/guided-demo'
import type { DemoPlay } from '@capi/shared/guided-demo-play'
import { createContext, useContext, useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'

/** What every part of the demo's screen is drawn from. */
export const StageContext = createContext<{
  device: DemoDevice
  play: DemoPlay
} | null>(null)

export function useStage() {
  const stage = useContext(StageContext)
  if (!stage) throw new Error('Outside the demo')
  return { ...stage, scene: stage.play.scene }
}

/** How small Capi is drawn in the room it has, and how tall it then is. */
interface Fit {
  scale: number
  height: number
  tight: boolean
}

/** Capi at its real width, made as small as the case it is drawn in. */
export function useFit(
  room: RefObject<HTMLElement | null>,
  device: DemoDevice,
): Fit | null {
  const [fit, setFit] = useState<Fit | null>(null)
  useLayoutEffect(() => {
    const box = room.current
    if (!box) return
    const measure = () => {
      const scale = box.clientWidth / DEMO_WIDTHS[device]
      if (scale === 0) return
      const height = box.clientHeight / scale
      setFit({ scale, height, tight: height < DEMO_TIGHT })
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(box)
    return () => watch.disconnect()
  }, [room, device])
  return fit
}

/**
 * The middle of a part of the demo's screen, in Capi's own pixels: as laid
 * out, so a panel still coming up is already at its place.
 */
export function middleOf(spot: HTMLElement, screen: HTMLElement) {
  let x = spot.offsetWidth / 2
  let y = spot.offsetHeight / 2
  let at: HTMLElement | null = spot
  while (at && at !== screen) {
    x += at.offsetLeft
    y += at.offsetTop
    at = at.offsetParent as HTMLElement | null
  }
  return { x, y }
}
