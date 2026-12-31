import {
  SWITCH_LINE,
  SWITCH_ROOM,
  SWITCH_STILL,
  switchSceneAt,
} from '@capi/shared/switch-scene'
import type { SwitchScene as Scene } from '@capi/shared/switch-scene'
import { ChevronRightIcon, WalletCardsIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'

const REDUCED = '(prefers-reduced-motion: reduce)'
const FINGER = 38

/** Puts one moment of the scene on the drawing. */
function draw(root: HTMLElement, scene: Scene) {
  const style = (part: string, values: Partial<CSSStyleDeclaration>) => {
    const node = root.querySelector<HTMLElement>(`[data-part="${part}"]`)
    if (node) Object.assign(node.style, values)
  }
  style('block', { height: `${SWITCH_LINE * (1 + scene.open)}px` })
  style('shortcut', { opacity: String(1 - scene.edit) })
  style('payment', { opacity: String(scene.edit) })
  style('settings', { opacity: String(scene.open) })
  style('arrow', { transform: `rotate(${90 * scene.open}deg)` })
  style('on', { opacity: String(scene.on) })
  style('knob', { transform: `translateX(${20 * scene.on}px)` })
  style('finger', {
    opacity: String(scene.finger),
    transform: `translate(${scene.x - FINGER / 2}px, ${scene.y - FINGER / 2}px) scale(${1 - 0.22 * scene.press})`,
  })
}

/**
 * How to turn the payments on, played again and again (#1821): drawn from
 * `@capi/shared/switch-scene` as in the phone app. With reduced motion, one
 * still picture: open and on.
 */
export function SwitchScene() {
  const drawing = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = drawing.current
    if (!root) return
    if (window.matchMedia(REDUCED).matches) {
      draw(root, SWITCH_STILL)
      return
    }
    let began: number | null = null
    let frame = requestAnimationFrame(function next(now) {
      began ??= now
      draw(root, switchSceneAt(now - began))
      frame = requestAnimationFrame(next)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <div
      ref={drawing}
      aria-hidden
      className="relative max-[360px]:-mx-4 max-[360px]:scale-90"
      style={SWITCH_ROOM}
    >
      <div
        data-part="block"
        className="bg-primary/12 relative overflow-hidden rounded-[22px] text-[17px] leading-none font-semibold"
        style={{ height: SWITCH_LINE }}
      >
        <div
          data-part="shortcut"
          className="absolute inset-x-0 top-0 flex items-center px-4"
          style={{ height: SWITCH_LINE }}
        >
          Capi
          <span className="bg-card ml-auto flex h-[40px] w-[100px] items-center justify-center rounded-full">
            Modifier
          </span>
        </div>
        <div
          data-part="payment"
          className="flex items-center gap-[10px] px-4"
          style={{ height: SWITCH_LINE, opacity: 0 }}
        >
          <span className="key-primary flex size-[38px] shrink-0 items-center justify-center rounded-[11px]">
            <WalletCardsIcon className="size-[20px]" />
          </span>
          <span className="text-left text-[14px] leading-[18px] whitespace-nowrap">
            N’importe quelle carte
            <br />
            est présentée
          </span>
          <span
            data-part="arrow"
            className="bg-card text-primary ml-auto flex size-[36px] items-center justify-center rounded-full"
          >
            <ChevronRightIcon className="size-[20px]" strokeWidth={2.8} />
          </span>
        </div>
        <div
          data-part="settings"
          className="flex items-center px-4"
          style={{ height: SWITCH_LINE, opacity: 0 }}
        >
          Automatisation
          <span className="bg-muted-foreground/35 relative ml-auto h-[32px] w-[52px] overflow-hidden rounded-full">
            <span
              data-part="on"
              className="bg-chart-3 absolute inset-0"
              style={{ opacity: 0 }}
            />
            <span
              data-part="knob"
              className="absolute top-[3px] left-[3px] size-[26px] rounded-full bg-white shadow-sm"
            />
          </span>
        </div>
      </div>
      <span
        data-part="finger"
        className="bg-foreground/30 ring-card absolute top-0 left-0 rounded-full ring-[3px]"
        style={{ width: FINGER, height: FINGER, opacity: 0 }}
      />
    </div>
  )
}
