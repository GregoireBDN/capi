/*
 * Ink centring, measured on the rendered pixels (#563).
 *
 * A box measurement (`getBoundingClientRect`) says nothing about where a
 * glyph's ink sits: a « 1 » has a wide left side bearing, a line box is
 * taller than the capitals, an icon's paths don't fill their 24px grid. So
 * every specimen is screenshotted twice, once as it is and once with its
 * ink hidden (`visibility: hidden`, layout unchanged), and the ink is what
 * changed between the two. Its bounds are compared with its box's centre,
 * or with another ink's (an icon beside its label, a count beside its tab's
 * label).
 *
 * A specimen is any element carrying `data-specimen` (its name) and:
 *
 * - `data-ink`: a selector, inside it, of what is centred (the digits, the
 *   icon); the specimen itself when it is `:scope`;
 * - `data-box`: a selector of the box it is centred in (default the
 *   specimen); or `data-ref`: a selector of another ink to line up with,
 *   vertically only (a label and its icon or count);
 * - `data-axes`: `xy` (default), `y` or `x`.
 *
 * Runs only under Vitest's browser mode (`page.screenshot`); in the
 * Storybook UI the page shows the specimens and their rule.
 */

/** Beyond this, a content reads as off-centre (CSS px, the issue's bar). */
export const MAX_OFFSET = 0.5

/** A row or column is ink when it changed by at least this share of the region's strongest change. */
const INK_THRESHOLD = 0.5

/** How far ink may overflow its element (CSS px): glyphs and strokes spill out of their boxes. */
const SPILL = 4

export interface Measure {
  name: string
  /** Ink centre minus the reference centre (CSS px); `null` on an axis not checked. */
  dx: number | null
  dy: number | null
}

interface Shot {
  data: Uint8ClampedArray
  width: number
  height: number
  /** Device pixels per CSS pixel. */
  scale: number
}

interface Bounds {
  left: number
  right: number
  top: number
  bottom: number
}

const nextFrame = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )

async function shoot(): Promise<Shot> {
  await nextFrame()
  // Only there under Vitest's browser mode; never bundled in Storybook's UI.
  const { page } = await import('@vitest/browser/context')
  const base64 = await page.screenshot({ save: false })
  const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob()
  const bitmap = await createImageBitmap(blob)
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No 2D canvas')
  context.drawImage(bitmap, 0, 0)
  const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height)
  return {
    data,
    width: bitmap.width,
    height: bitmap.height,
    scale: bitmap.width / document.documentElement.clientWidth,
  }
}

function within(scope: Element, selector: string | undefined): Element[] {
  if (!selector || selector === ':scope') return [scope]
  return [...scope.querySelectorAll(selector)]
}

function union(elements: Element[]): Bounds {
  const rects = elements.map((element) => element.getBoundingClientRect())
  return {
    left: Math.min(...rects.map((rect) => rect.left)),
    right: Math.max(...rects.map((rect) => rect.right)),
    top: Math.min(...rects.map((rect) => rect.top)),
    bottom: Math.max(...rects.map((rect) => rect.bottom)),
  }
}

/** The bounds (CSS px) of what changed between two shots around `area`. */
function inkBounds(before: Shot, after: Shot, area: Bounds): Bounds | null {
  const { scale } = before
  const x0 = Math.max(0, Math.floor((area.left - SPILL) * scale))
  const x1 = Math.min(before.width, Math.ceil((area.right + SPILL) * scale))
  const y0 = Math.max(0, Math.floor((area.top - SPILL) * scale))
  const y1 = Math.min(before.height, Math.ceil((area.bottom + SPILL) * scale))
  const rows = new Float64Array(y1 - y0)
  const columns = new Float64Array(x1 - x0)
  let strongest = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * before.width + x) * 4
      const change = Math.max(
        Math.abs(before.data[i]! - after.data[i]!),
        Math.abs(before.data[i + 1]! - after.data[i + 1]!),
        Math.abs(before.data[i + 2]! - after.data[i + 2]!),
      )
      rows[y - y0] = Math.max(rows[y - y0]!, change)
      columns[x - x0] = Math.max(columns[x - x0]!, change)
      strongest = Math.max(strongest, change)
    }
  }
  if (strongest === 0) return null
  const edges = (profile: Float64Array, origin: number) => {
    let first = -1
    let last = -1
    profile.forEach((value, index) => {
      if (value >= strongest * INK_THRESHOLD) {
        if (first < 0) first = index
        last = index
      }
    })
    return [(origin + first) / scale, (origin + last + 1) / scale] as const
  }
  const [top, bottom] = edges(rows, y0)
  const [left, right] = edges(columns, x0)
  return { left, right, top, bottom }
}

const centreX = (bounds: Bounds) => (bounds.left + bounds.right) / 2
const centreY = (bounds: Bounds) => (bounds.top + bounds.bottom) / 2
const round = (value: number) => Math.round(value * 100) / 100

/** Hides every element of `elements` while `shot` runs. */
async function without(elements: Element[]): Promise<Shot> {
  const styled = elements.filter(
    (element): element is HTMLElement | SVGElement =>
      element instanceof HTMLElement || element instanceof SVGElement,
  )
  const before = styled.map((element) => element.style.visibility)
  styled.forEach((element) => (element.style.visibility = 'hidden'))
  try {
    return await shoot()
  } finally {
    styled.forEach((element, index) => {
      element.style.visibility = before[index]!
    })
  }
}

/** Measures every `[data-specimen]` under `root`. */
export async function measureSpecimens(
  root: HTMLElement,
  fraction = 0,
): Promise<Measure[]> {
  await document.fonts.ready
  const specimens = [...root.querySelectorAll<HTMLElement>('[data-specimen]')]
  const parts = specimens.map((specimen) => ({
    specimen,
    ink: within(specimen, specimen.dataset['ink']),
    ref: specimen.dataset['ref']
      ? within(specimen, specimen.dataset['ref'])
      : null,
  }))
  for (const { specimen, ink, ref } of parts) {
    if (ink.length === 0 || ref?.length === 0) {
      throw new Error(
        `Specimen « ${specimen.dataset['specimen']} »: nothing matches its ink or ref`,
      )
    }
  }
  // Every specimen on whole pixels, or at `fraction` of one for those that
  // keep themselves on whole pixels (`data-anywhere`: the count discs, with
  // `useWholePixel`). Chromium draws an HTML text's baseline on a whole CSS
  // pixel, so a box landing at y.5 shows its text up to 0.5px high or low
  // (the owner saw it on the « 18 » of a tab, #563): a disc that small must
  // not depend on where the page puts it. A larger control's label keeps
  // that half pixel.
  for (const { specimen } of parts) {
    specimen.style.left = specimen.style.top = ''
  }
  for (const { specimen } of parts) {
    const { left, top } = specimen.getBoundingClientRect()
    specimen.style.position = 'relative'
    const shift = specimen.dataset['anywhere'] === undefined ? 0 : fraction
    specimen.style.left = `${Math.round(left) - left + shift}px`
    specimen.style.top = `${Math.round(top) - top + shift}px`
  }
  // What re-places itself on a layout change (`useWholePixel`) does it now.
  window.dispatchEvent(new Event('resize'))

  // No transition between the shots (a theme switch, a hover fading out).
  const still = document.createElement('style')
  still.textContent =
    '*, *::before, *::after { transition: none !important; animation: none !important; }'
  document.head.append(still)
  let base: Shot, noInk: Shot, noRef: Shot
  try {
    base = await shoot()
    noInk = await without(parts.flatMap((part) => part.ink))
    noRef = await without(parts.flatMap((part) => part.ref ?? []))
  } finally {
    still.remove()
  }

  return parts.map(({ specimen, ink, ref }) => {
    const name = specimen.dataset['specimen'] ?? '?'
    const axes = specimen.dataset['axes'] ?? (ref ? 'y' : 'xy')
    const inkArea = inkBounds(base, noInk, union(ink))
    if (!inkArea) throw new Error(`Specimen « ${name} »: no ink found`)
    let target: Bounds
    if (ref) {
      const refArea = inkBounds(base, noRef, union(ref))
      if (!refArea) throw new Error(`Specimen « ${name} »: no ref ink found`)
      target = refArea
    } else {
      target = union(within(specimen, specimen.dataset['box']))
    }
    return {
      name,
      dx: axes.includes('x') ? round(centreX(inkArea) - centreX(target)) : null,
      dy: axes.includes('y') ? round(centreY(inkArea) - centreY(target)) : null,
    }
  })
}

/** The measures past `MAX_OFFSET`, as readable lines. */
export function offCentre(measures: Measure[]): string[] {
  return measures
    .filter(
      ({ dx, dy }) =>
        Math.abs(dx ?? 0) > MAX_OFFSET || Math.abs(dy ?? 0) > MAX_OFFSET,
    )
    .map(
      ({ name, dx, dy }) => `${name}: dx ${dx ?? '–'} px, dy ${dy ?? '–'} px`,
    )
}
