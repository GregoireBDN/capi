import {
  SKY_HEIGHT,
  SKY_STOPS,
  skyPlace,
  skyStop,
} from '@capi/shared/theme-sky'
import type { SkyTheme } from '@capi/shared/theme-sky'
import { ToggleGroup } from 'radix-ui'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useThemePreference } from '#/lib/use-theme-preference'
import { drawSky } from './draw-sky'
import { SkyDrawing } from './SkyDrawing'
import { Spring } from './spring'
import { useSkyDrag } from './use-sky-drag'

/** A phone's, until the sky is measured. */
const FIRST_WIDTH = 346

/** Whole on screen, under no bar: it may then be drawn over the circle. */
function isClear(sky: HTMLElement) {
  const { left, width, top, bottom } = sky.getBoundingClientRect()
  return [top + 1, bottom - 1].every((y) =>
    sky.contains(document.elementFromPoint(left + width / 2, y)),
  )
}

function useSky(mode: SkyTheme) {
  const box = useRef<HTMLDivElement>(null)
  const picture = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(FIRST_WIDTH)
  const shown = useRef(width)
  const spring = useRef<Spring>(undefined)
  spring.current ??= new Spring(skyStop(mode), (at) => {
    if (picture.current) drawSky(picture.current, at, shown.current)
  })
  const moving = spring.current
  // Before the paint: the picture is drawn by day until then.
  useLayoutEffect(() => {
    shown.current = width
    moving.hold(moving.at, moving.speed)
  }, [moving, width])
  useEffect(() => {
    if (!box.current) return
    const watch = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry.contentRect.width) || FIRST_WIDTH),
    )
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [])
  // Chosen elsewhere, or read as the page opens: at its place at once.
  const chosenHere = useRef(false)
  useLayoutEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (chosenHere.current && !still) moving.to(skyStop(mode))
    else moving.hold(skyStop(mode))
    chosenHere.current = false
  }, [moving, mode])
  useEffect(() => () => moving.stop(), [moving])
  return { box, picture, width, moving, chosenHere }
}

/**
 * Compte › Apparence (the owner's « Le ciel à faire glisser », 2026-12-31,
 * #1858): the sun is pushed along its path, night falls, it becomes the
 * moon, and the page's new colours open as a circle from it. A tap on the
 * sky or on a word does the same; the words are the radio buttons of the
 * keyboard and of a screen reader. Applied at once, saved on the account.
 */
export function SkyPicker({ labelledBy }: { labelledBy: string }) {
  const { mode, setPreference } = useThemePreference()
  const { box, picture, width, moving, chosenHere } = useSky(mode)

  const stay = () => moving.to(skyStop(mode))
  function choose(theme: SkyTheme) {
    const sky = box.current
    if (theme === mode || !sky) return stay()
    chosenHere.current = true
    sky.toggleAttribute('data-sky-over', isClear(sky))
    const { left, top } = sky.getBoundingClientRect()
    const moon = skyPlace(skyStop(theme), width)
    void setPreference(theme, { x: left + moon.x, y: top + moon.y })
  }

  return (
    <div>
      <div
        ref={box}
        {...useSkyDrag(moving, choose, stay)}
        className="card-surface rounded-card cursor-grab touch-pan-y overflow-hidden select-none active:cursor-grabbing"
        style={{ height: SKY_HEIGHT }}
      >
        <SkyDrawing ref={picture} width={width} />
      </div>
      <ToggleGroup.Root
        type="single"
        role="radiogroup"
        aria-labelledby={labelledBy}
        value={mode}
        onValueChange={(value) => {
          if (value) choose(value as SkyTheme)
        }}
        className="mt-1 grid grid-cols-3"
      >
        {SKY_STOPS.map(({ value, label }) => (
          <ToggleGroup.Item
            key={value}
            value={value}
            role="radio"
            aria-checked={mode === value}
            className="text-muted-foreground data-[state=on]:text-foreground focus-visible:ring-ring/50 min-h-11 rounded-md text-[16px] font-medium outline-none focus-visible:ring-[3px] data-[state=on]:font-bold"
          >
            {label}
          </ToggleGroup.Item>
        ))}
      </ToggleGroup.Root>
    </div>
  )
}
