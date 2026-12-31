import { SKY_BODY, SKY_DRIFT, skyFade, skyPlace } from '@capi/shared/theme-sky'

const FADES = ['dusk', 'night', 'stars', 'hills', 'clouds'] as const

/** Puts the picture's parts where they are when the body is at `at`. */
export function drawSky(sky: SVGSVGElement, at: number, width: number) {
  const set = (part: string, name: string, value: string | number) => {
    for (const drawn of sky.querySelectorAll(`[data-sky='${part}']`))
      drawn.setAttribute(name, String(value))
  }
  const { x, y } = skyPlace(at, width)
  const night = Math.min(1, Math.max(0, at))
  set('body', 'transform', `translate(${x} ${y})`)
  // The moon comes over the sun from its right side.
  set('moon', 'x', SKY_BODY + 1 - (2 * SKY_BODY + 2) * night)
  set('glow', 'r', 44 - 8 * night)
  set('glow', 'fill-opacity', 0.4 - 0.22 * night)
  set('clouds', 'transform', `translate(${at * SKY_DRIFT} 0)`)
  sky.style.visibility = 'visible'
  for (const part of FADES) set(part, 'opacity', skyFade(part, at))
}
