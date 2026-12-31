import { coveredText, namesIn } from '@capi/shared/covered-text'
import type { CoveredNames } from '@capi/shared/covered-text'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'

/**
 * A tester's picture of the page (#1686, docs/domain/feedback.md): the shell,
 * and the panels open over it (#1845), as they stand in the window, redrawn from a copy where every amount and
 * every name of theirs is covered (`@capi/shared/covered-text`). The page
 * itself never changes, and nothing leaves the browser: the copy is drawn as
 * an SVG in a canvas.
 */

/** The longest side, in the picture's own pixels. */
const LONGEST_SIDE = 1800
const MOST_SCALE = 2
/** Safari draws an SVG's fonts and images only once it has seen them. */
const SAFARI_REDRAWS = 3
const SAFARI_REDRAW_MS = 150
/** Capi's own pictures; any other may show a shop, a bank or a face. */
const OWN_PICTURE = /^\/(brand|icons|errors)\//
const BLANK =
  'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

const pause = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms))

async function dataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Font not read'))
    reader.readAsDataURL(blob)
  })
}

/** What a tester sees when they touch their tab. */
export interface Shown {
  /** The shell alone, or the whole body when a panel is over it. */
  page: HTMLElement
  /** The body's own children then: the panel « Un retour » is not one. */
  layers: ReadonlySet<Element>
}

/** To be read before anything opens to show the picture. */
export function whatIsShown(): Shown {
  const shell = document.querySelector<HTMLElement>('[data-app-shell]')
  const covered = document.querySelector('[role$="dialog"][data-state="open"]')
  return {
    page: shell && !covered ? shell : document.body,
    layers: new Set(
      [...document.body.children].filter(
        (child) => !child.matches('[data-over-panels], script'),
      ),
    ),
  }
}

/** The page's upright fonts with their files inside, read once. */
let fonts: Promise<string> | undefined

function fontCss(): Promise<string> {
  fonts ??= readFonts().catch(() => {
    fonts = undefined
    return ''
  })
  return fonts
}

async function readFonts(): Promise<string> {
  const faces = [...document.styleSheets].flatMap((sheet) =>
    [...sheet.cssRules]
      .filter((rule) => rule instanceof CSSFontFaceRule)
      .filter(({ style }) => style.getPropertyValue('font-style') !== 'italic')
      .map((rule) => ({
        text: rule.cssText,
        base: sheet.href ?? document.baseURI,
      })),
  )
  const embedded = await Promise.all(
    faces.map(async ({ text, base }) => {
      const file = /url\(["']?([^"')]+)["']?\)/.exec(text)?.[1]
      if (!file || file.startsWith('data:')) return text
      return text.replace(file, await dataUrl(new URL(file, base).href))
    }),
  )
  return embedded.join('\n')
}

/**
 * Leaves out what the window does not show: what is hidden or below it, and
 * what came over the page since.
 */
function isDrawn(node: Node, layers: ReadonlySet<Element>): boolean {
  if (!(node instanceof HTMLElement)) return true
  if (node.parentElement === document.body && !layers.has(node)) return false
  if (node.getBoundingClientRect().top > window.innerHeight) return false
  return getComputedStyle(node).display !== 'none'
}

function withoutScrollbar(copy: Node): void {
  if (copy instanceof HTMLElement) copy.style.scrollbarWidth = 'none'
}

/** The page is copied this long at a time, then answers the finger. */
const SLICE_MS = 6

/**
 * Lets the browser draw and answer between two slices of a long work, which
 * froze the page for seconds on a phone (#1845). Throws once given up.
 */
function pacer(signal?: AbortSignal): () => Promise<void> | undefined {
  let since = performance.now()
  return () => {
    signal?.throwIfAborted()
    if (performance.now() - since < SLICE_MS) return
    return pause(0).then(() => {
      since = performance.now()
    })
  }
}

function coverField(field: Element): void {
  field.removeAttribute('value')
  if (field instanceof HTMLTextAreaElement) field.textContent = ''
}

function coverPicture(picture: HTMLImageElement): void {
  const { pathname, protocol } = new URL(picture.src, document.baseURI)
  if (protocol !== 'data:' && OWN_PICTURE.test(pathname)) return
  picture.removeAttribute('srcset')
  picture.src = BLANK
  picture.style.background = 'rgb(128 128 128 / 0.35)'
}

/** Money in or out by its colour, as in `globals.css` (Mode discret). */
const TELLING = '.text-chart-delta-good, .text-chart-delta-bad'

/** Hidden amounts take the text's colour: here never one that tells a side. */
function coverColour(text: Text): void {
  const telling = text.parentElement?.closest<HTMLElement>(TELLING)
  if (!telling) return
  // The copy writes its colour on each element, down to the text.
  let element = text.parentElement
  while (element && element !== telling) {
    element.style.color = 'inherit'
    element = element.parentElement
  }
  telling.style.color = 'inherit'
}

/** A code or a key shown once opens the account: none of it, letters included. */
const SECRET = '[data-secret]'

const pictured = (text: Text, names: CoveredNames) =>
  text.data.trim() && text.parentElement?.closest(SECRET)
    ? HIDDEN_AMOUNT
    : coveredText(text.data, names)

/** Covers, in the copy, all that is not Capi's own. */
export function coverCopy(copy: Node, names: CoveredNames): void {
  const texts = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT)
  while (texts.nextNode()) {
    const text = texts.currentNode as Text
    const covered = pictured(text, names)
    if (covered === text.data) continue
    text.data = covered
    coverColour(text)
  }
  if (!(copy instanceof Element)) return
  for (const field of copy.querySelectorAll('input, textarea'))
    coverField(field)
  for (const picture of copy.querySelectorAll('img')) coverPicture(picture)
}

/** An empty document whose elements have the browser's default look. */
function plainFrame(): HTMLIFrameElement {
  const frame = document.createElement('iframe')
  frame.width = '0'
  frame.height = '0'
  frame.style.cssText = 'position:fixed;visibility:hidden'
  frame.setAttribute('aria-hidden', 'true')
  document.body.append(frame)
  return frame
}

const isSafari = () =>
  /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent)

async function draw(svg: SVGElement, scale: number) {
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(window.innerWidth * scale)
  canvas.height = Math.round(window.innerHeight * scale)
  const drawing = canvas.getContext('2d')
  if (!drawing) throw new Error('No canvas')
  drawing.fillStyle = getComputedStyle(document.body).backgroundColor
  for (let left = isSafari() ? SAFARI_REDRAWS : 1; left > 0; left -= 1) {
    drawing.fillRect(0, 0, canvas.width, canvas.height)
    drawing.drawImage(image, 0, 0, canvas.width, canvas.height)
    if (left > 1) await pause(SAFARI_REDRAW_MS)
  }
  return canvas
}

/**
 * What was shown as a picture, names and amounts covered. `answers`: what
 * the page got from the API, where the names are. Throws when the browser
 * can't draw it: the words then go alone.
 */
export async function pagePicture(
  { page, layers }: Shown,
  answers: readonly unknown[],
  signal?: AbortSignal,
): Promise<HTMLCanvasElement> {
  const { createContext, domToForeignObjectSvg } =
    await import('modern-screenshot')
  const names = namesIn(answers)
  const breathe = pacer(signal)
  const context = await createContext(page, {
    width: window.innerWidth,
    height: window.innerHeight,
    font: { cssText: await fontCss() },
    filter: (node) => isDrawn(node, layers),
    features: { restoreScrollPosition: true, copyScrollbar: false },
    onCloneEachNode: (copy) => {
      withoutScrollbar(copy)
      return breathe()
    },
    onCloneNode: (copy) => coverCopy(copy, names),
    autoDestruct: true,
  })
  // Its own frame is written as HTML, which Trusted Types refuse (#846).
  context.sandbox = plainFrame()
  const svg = await domToForeignObjectSvg(context)
  const longest = Math.max(window.innerWidth, window.innerHeight)
  return draw(svg, Math.min(MOST_SCALE, LONGEST_SIDE / longest))
}
