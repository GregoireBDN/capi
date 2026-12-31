import { MessageCircleWarningIcon } from 'lucide-react'
import { useCallback, useRef } from 'react'
import { FEEDBACK_TAB, tabScene } from '@capi/shared/feedback-tab'
import type { TabScene } from '@capi/shared/feedback-tab'

const ASLEEP = tabScene(0)

const iconAt = ({ icon }: TabScene) =>
  `translate(${icon.x - FEEDBACK_TAB.icon / 2}px, ${-FEEDBACK_TAB.icon / 2}px) scale(${icon.scale})`

/**
 * The drop itself, drawn from the screen's edge. `draw` moves it without
 * React: a spring's frame changes four attributes.
 */
export function useFeedbackDrop() {
  const drop = useRef<HTMLDivElement>(null)
  const draw = useCallback((open: number) => {
    const node = drop.current
    if (!node) return
    const scene = tabScene(open)
    node.querySelector('path')?.setAttribute('d', scene.path)
    const [icon, label] = node.querySelectorAll<HTMLElement>('[data-part]')
    icon.style.transform = iconAt(scene)
    label.style.transform = `translate(${scene.label.x}px, -50%)`
    label.style.opacity = String(scene.label.opacity)
  }, [])
  const drawn = (
    <div
      ref={drop}
      aria-hidden
      className="text-(--drop-ink) pointer-events-none absolute top-0 right-0 size-0"
    >
      <svg
        width="1"
        height="1"
        className="text-(--drop) absolute top-0 left-0 block overflow-visible drop-shadow-[0_5px_9px_color-mix(in_srgb,var(--primary)_42%,transparent)]"
      >
        <path d={ASLEEP.path} fill="currentColor" />
      </svg>
      <span
        data-part="icon"
        className="absolute top-0 left-0"
        style={{ transform: iconAt(ASLEEP) }}
      >
        <MessageCircleWarningIcon
          size={FEEDBACK_TAB.icon}
          strokeWidth={2.1}
          className="block"
        />
      </span>
      <span
        data-part="label"
        className="absolute top-0 left-0 leading-none font-semibold whitespace-nowrap"
        style={{
          fontSize: FEEDBACK_TAB.text,
          transform: `translate(${ASLEEP.label.x}px, -50%)`,
          opacity: 0,
        }}
      >
        {FEEDBACK_TAB.label}
      </span>
    </div>
  )
  return { drawn, draw }
}
