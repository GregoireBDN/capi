import { CATEGORY_PALETTE } from './palette'

/**
 * A colour outside the swatches, for a category or an envelope (#1519, the
 * owner's « La roue », 2027-01-01), the same in the web and the phone app: a
 * hue on a wheel, from 0 to 359 and clockwise from the top, then how light it
 * is. Colours are mixed in OKLCH, so that two hues of one tone look as light.
 */
export interface WheelSpot {
  hue: number
  /** Its place in `WHEEL_TONES`. */
  tone: number
}

/** From the lightest to the deepest, beside the hue's own lightness. */
const TONES = [
  { label: 'Très clair', by: 0.14 },
  { label: 'Clair', by: 0.07 },
  { label: 'Vif', by: 0 },
  { label: 'Soutenu', by: -0.08 },
  { label: 'Foncé', by: -0.16 },
  { label: 'Très foncé', by: -0.24 },
] as const

export const WHEEL_TONES: readonly string[] = TONES.map(({ label }) => label)
const LIVELY = 2

/** As lively as a screen shows it: lowered where it cannot. */
const CHROMA = 0.2
/** White words still stand out on it. */
const LIGHTEST = 0.86

/** What a hue is called, up to its last degree. */
const HUE_NAMES = [
  { until: 10, name: 'Rose' },
  { until: 40, name: 'Rouge' },
  { until: 70, name: 'Orange' },
  { until: 110, name: 'Jaune' },
  { until: 165, name: 'Vert' },
  { until: 215, name: 'Turquoise' },
  { until: 275, name: 'Bleu' },
  { until: 325, name: 'Violet' },
  { until: 360, name: 'Rose' },
] as const

/** Once round the wheel, whatever was added: -10 is 350. */
export const turned = (hue: number) => ((Math.round(hue) % 360) + 360) % 360

export const hueName = (hue: number): string =>
  HUE_NAMES.find(({ until }) => turned(hue) < until)?.name ?? 'Rose'

/** The lightness at which a hue is the liveliest: yellow is pale, blue not. */
const lively = (hue: number) =>
  0.62 + 0.15 * Math.exp(-(((hue - 92) / 38) ** 2))

const toLinear = (light: number, chroma: number, hue: number) => {
  const angle = (hue * Math.PI) / 180
  const a = chroma * Math.cos(angle)
  const b = chroma * Math.sin(angle)
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

const shown = (rgb: readonly number[]) =>
  rgb.every((part) => part > -0.0005 && part < 1.0005)

/** One of red, green and blue, as two hexadecimal figures. */
function toHex(part: number): string {
  const own = Math.min(Math.max(part, 0), 1)
  const coded =
    own <= 0.0031308 ? 12.92 * own : 1.055 * own ** (1 / 2.4) - 0.055
  return Math.round(coded * 255)
    .toString(16)
    .padStart(2, '0')
}

/** The colour at a place, as the API keeps it: lowercase `#rrggbb`. */
export function wheelColor({ hue, tone }: WheelSpot): string {
  const light = Math.min(lively(hue) + TONES[tone].by, LIGHTEST)
  let chroma = CHROMA
  let rgb = toLinear(light, chroma, hue)
  while (chroma > 0 && !shown(rgb)) {
    chroma -= 0.004
    rgb = toLinear(light, chroma, hue)
  }
  return `#${rgb.map(toHex).join('')}`
}

const toLight = (coded: number) =>
  coded <= 0.04045 ? coded / 12.92 : ((coded + 0.055) / 1.055) ** 2.4

/** Where a colour is on the wheel, or the place nearest to it. */
export function wheelSpot(color: string): WheelSpot {
  const [, ...parts] = /^#(..)(..)(..)$/.exec(color) ?? []
  // A colour of the theme, not one chosen: the wheel's first place.
  if (parts.length === 0) return { hue: 0, tone: LIVELY }
  const [r, g, b] = parts.map((part) => toLight(parseInt(part, 16) / 255))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const light = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const across = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const up = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const hue = turned((Math.atan2(up, across) * 180) / Math.PI)
  const gaps = TONES.map(({ by }) =>
    Math.abs(Math.min(lively(hue) + by, LIGHTEST) - light),
  )
  return { hue, tone: gaps.indexOf(Math.min(...gaps)) }
}

/** Whether a colour is none of the swatches. */
export const isFreeColor = (color: string | null) =>
  color !== null && !CATEGORY_PALETTE.some(({ value }) => value === color)

/** What a colour is called: its swatch's name, else its hue's. */
export const colorName = (color: string): string =>
  CATEGORY_PALETTE.find(({ value }) => value === color)?.label ??
  hueName(wheelSpot(color).hue)

/** The point of a hue, `radius` away from the middle of a `size` square. */
export function wheelPoint(hue: number, radius: number, size: number) {
  const angle = ((hue - 90) * Math.PI) / 180
  return {
    x: size / 2 + radius * Math.cos(angle),
    y: size / 2 + radius * Math.sin(angle),
  }
}

/** The hue under a finger, from the corner of a `size` square. */
export const hueAt = (x: number, y: number, size: number) =>
  turned((Math.atan2(y - size / 2, x - size / 2) * 180) / Math.PI + 90)

const ARC = 3

/** The wheel drawn as short arcs of one colour each: SVG has no such ring. */
export function wheelArcs(size: number, width: number) {
  const radius = (size - width) / 2
  const at = (hue: number) => {
    const { x, y } = wheelPoint(hue, radius, size)
    return `${x.toFixed(2)} ${y.toFixed(2)}`
  }
  return Array.from({ length: 360 / ARC }, (_, index) => index * ARC).map(
    (hue) => ({
      color: wheelColor({ hue, tone: LIVELY }),
      // A little over the next one: no gap shows between them.
      path: `M ${at(hue)} A ${radius} ${radius} 0 0 1 ${at(hue + ARC + 0.6)}`,
    }),
  )
}
