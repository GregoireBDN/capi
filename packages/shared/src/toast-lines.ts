/**
 * The two shapes of a toast (#1628, the owner): its words on **one line** when
 * they fit the screen, else **two lines by design**, what happened and, under
 * it, what to do or which one. Never a sentence that wraps wherever it ends.
 *
 * A text says where it may be cut: « · », then « : », then a comma, else before
 * « à », « dans » or « avec » and the name it brings. « Budget
 * pas enregistré, réessayez » is one line on a computer, « Budget pas
 * enregistré » over « Réessayez » on a small phone.
 */
export interface ToastLines {
  title: string
  detail?: string
}

export interface ToastRoom {
  /** The screen's width, in px. */
  screen: number
  /** The action's word, « Annuler ». */
  action?: string
  /** The phone's own text size, 1 unless the user made it larger. */
  textScale?: number
}

/** The bubble, the same on the web (`sonner.tsx`) and in the app (`Toast.tsx`). */
const TITLE_SIZE = 16.5
const DETAIL_SIZE = 15
const WIDEST = 572
const SIDES = 24
/** The disc with the air on its two sides, then the air on the right. */
const DISC = 11 + 28 + 11
const END = 20
/** The action's own air, and the bubble's on its right. */
const ACTION = 11 + 6 + 12 + 8
/** The widths below are an estimate, a hundredth or two off. */
const MARGIN = 4
/** Under this width the words are a little smaller. */
const SMALL_SCREEN = 360

/** Each letter's width in Instrument Sans at 600, as a share of its size. */
const WIDTHS: [letters: string, width: number][] = [
  ['·', 0.14],
  [' \u00a0\u202f', 0.19],
  ["iîïljI.,’':;!|()", 0.27],
  ['frt1-', 0.4],
  ['szJ/', 0.5],
  ['mwMW', 0.9],
  ['OÔQNGH', 0.78],
  ['ACDRUVXYÀÇ', 0.73],
  ['BEÉFKLPST', 0.65],
]
const OTHER = 0.6

/** The width of words set at 600, in px; the same words at 400 are narrower. */
export function toastTextWidth(text: string, size = TITLE_SIZE): number {
  let width = 0
  for (const letter of text) {
    width += WIDTHS.find(([letters]) => letters.includes(letter))?.[1] ?? OTHER
  }
  return width * size
}

/** How much smaller the words are on a very small screen. */
export const toastTextScale = (screen: number) =>
  screen < SMALL_SCREEN ? 0.89 : 1

/** The width left to the words, in px at their full size. */
function roomFor({ screen, action, textScale = 1 }: ToastRoom): number {
  const scale = toastTextScale(screen) * textScale
  const bubble = Math.min(screen - SIDES, WIDEST)
  const end = action ? ACTION + toastTextWidth(action) * scale : END
  return (bubble - DISC - end - MARGIN) / scale
}

const fits = ({ title, detail = '' }: ToastLines, room: number) =>
  toastTextWidth(title) <= room && toastTextWidth(detail, DETAIL_SIZE) <= room

const CUTS = [/\s·\s/, /\s:\s/, /,\s/, /\s(?=(?:à|dans|avec)\s)/]

const capitalised = (text: string) =>
  text.charAt(0).toLocaleUpperCase('fr') + text.slice(1)

/** The text on one line, or cut in two where it says it may be. */
export function toastLines(text: string, on: ToastRoom): ToastLines {
  const room = roomFor(on)
  if (toastTextWidth(text) <= room) return { title: text }
  const cuts = CUTS.flatMap((mark) => {
    const at = mark.exec(text)
    if (!at) return []
    const detail = text.slice(at.index + at[0].length)
    return [{ title: text.slice(0, at.index), detail: capitalised(detail) }]
  })
  return (
    cuts.find((lines) => fits(lines, room)) ?? cuts.at(0) ?? { title: text }
  )
}

/** Whether a text holds in its lines on this screen, without « … ». */
export const toastFits = (text: string, on: ToastRoom) =>
  fits(toastLines(text, on), roomFor(on))
