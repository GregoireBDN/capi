/**
 * The page's figure in a phone's folded header (the owner's « Le chiffre te
 * suit », 2026-12-31, #1838), the same rule in the web and the phone app: a
 * page's big figure enters the header once it has slid under it, and leaves
 * when it is back in sight.
 */
export interface HeadFigure {
  /**
   * Already written: whole euros, or the stars of « Mode discret ». None on
   * a day of moves between accounts alone.
   */
  value?: string
  /** What it is, when the page's own name does not say it: « Liquidités ». */
  name?: string
  /** Its name goes before the page's month: the day being read. */
  leads?: boolean
}

/** A figure that has slid under the header, and where it stands on the page. */
export interface PassedFigure extends HeadFigure {
  at: number
}

/** Of several figures, the one the reader has just passed. */
export function figureInHead(
  passed: Iterable<PassedFigure>,
): PassedFigure | null {
  let last: PassedFigure | null = null
  for (const figure of passed)
    if (last === null || figure.at >= last.at) last = figure
  return last
}

/**
 * The folded header's second line: the figure's name when it leads, else
 * the month, which stays a key (`null`: draw it), else the figure's name,
 * else the page's own few words.
 */
export function headWords({
  figure,
  month,
  words,
}: {
  figure: HeadFigure | null
  /** The page has a month (or a year) in its header. */
  month: boolean
  /** The page's few words, or the group it shows. */
  words?: string
}): string | null {
  if (figure?.leads && figure.name) return figure.name
  if (month) return null
  return figure?.name ?? words ?? null
}

/**
 * How far the header is folded, from 0, whole, to 1, one line: it loses the
 * height the page has moved, so the rows stay as far under it. A page too
 * short to move that far keeps it whole.
 */
export function headFold({
  moved,
  room,
  farthest,
}: {
  moved: number
  /** What the header loses from whole to folded. */
  room: number
  /** The farthest the page can move. */
  farthest: number
}): number {
  'worklet'
  if (room <= 0 || farthest < room) return 0
  return Math.min(1, Math.max(0, moved / room))
}
