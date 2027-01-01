/**
 * The files of the user's blue bubble (#1676, the owner's « Une ligne par
 * fichier », 2027-01-01): a line each, a small sheet drawn in full colour
 * and its name. The web and the app draw the same shapes from here; what is
 * in the file is never drawn.
 */

import { givenName } from './given-files'
import { isPdfFile, isPhotoFile, isStatementFile } from './import-queue'
import type { QueuedFile } from './import-queue'

/** What a sheet shows: lines of text, a table, a photo. */
export type SheetKind = 'page' | 'table' | 'photo'
/** One of the mosaic's full colours. */
export type SheetTone = 'orange' | 'pink' | 'yellow' | 'green' | 'violet'

export interface GivenSheet<TFile> {
  given: TFile
  name: string
  kind: SheetKind
  tone: SheetTone
}

/** The lines shown; over that, the last says how many others there are. */
const MOST = 5
/** From one page to the next, so that two statements are told apart. */
const PAGES = ['orange', 'pink', 'yellow'] as const
const TONES = { table: 'green', photo: 'violet' } as const

const kindOf = (file: QueuedFile): SheetKind => {
  if (isPhotoFile(file)) return 'photo'
  return isStatementFile(file) && !isPdfFile(file) ? 'table' : 'page'
}

/** A line each, at most five; « et 8 autres » in place of the rest. */
export function givenSheets<TFile extends { file: QueuedFile }>(
  files: readonly TFile[],
): { sheets: GivenSheet<TFile>[]; others: string | null } {
  const shown = files.length > MOST ? files.slice(0, MOST - 1) : files
  let pages = 0
  const sheets = shown.map((given) => {
    const kind = kindOf(given.file)
    const tone: SheetTone =
      kind === 'page' ? PAGES[pages++ % PAGES.length] : TONES[kind]
    return { given, name: givenName(given.file), kind, tone }
  })
  const left = files.length - shown.length
  return { sheets, others: left > 0 ? `et ${left} autres` : null }
}

/** A mark of a sheet: a line of text, or a cell. */
interface SheetMark {
  x: number
  y: number
  width: number
  height: number
  rx: number
  /** The title, or the table's head: not faded. */
  strong: boolean
}

/** The drawing's own units: a sheet with its corner folded. */
export const SHEET = {
  width: 120,
  height: 160,
  paper:
    'M16 0H80L120 40V144A16 16 0 0 1 104 160H16A16 16 0 0 1 0 144V16A16 16 0 0 1 16 0Z',
  fold: 'M80 0V24A16 16 0 0 0 96 40H120Z',
  /** A photo's: a sun over hills. */
  sun: { cx: 42, cy: 62, r: 14 },
  hills:
    'M0 128L34 92L62 120L88 84L120 118V144A16 16 0 0 1 104 160H16A16 16 0 0 1 0 144Z',
  faded: 0.6,
} as const

const line = (y: number, width: number): SheetMark => ({
  ...{ x: 18, y, width, height: 9, rx: 4.5 },
  strong: false,
})

export const SHEET_MARKS: Record<Exclude<SheetKind, 'photo'>, SheetMark[]> = {
  page: [
    { x: 18, y: 28, width: 40, height: 13, rx: 6.5, strong: true },
    line(62, 84),
    line(82, 64),
    line(102, 76),
    line(122, 52),
  ],
  table: [54, 76, 98, 120].flatMap((y) =>
    [16, 47, 78].map((x) => ({
      ...{ x, y, width: 26, height: 16, rx: 5 },
      strong: y === 54,
    })),
  ),
}
