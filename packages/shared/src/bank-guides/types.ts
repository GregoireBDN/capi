/** Where a path is followed: on the bank's website, or in its app. */
export type GuidePlace = 'site' | 'app'

/** How wide a grey line is, for what the drawing leaves out. */
export type GuideLineWidth = 'short' | 'medium' | 'long'

/** One piece of a drawn screen, top to bottom. */
export type GuidePiece =
  /** A grey line: something on the bank's page the guide does not need. */
  | { kind: 'line'; width: GuideLineWidth }
  /** A row of a list (an account), named or left grey. */
  | { kind: 'row'; label?: string }
  /** A button, `filled` when it is the page's main one. */
  | { kind: 'button'; label: string; filled?: boolean }
  /** Two date fields, « from » and « to ». */
  | { kind: 'dates' }
  /** An open menu: its entries, one under the other. */
  | { kind: 'menu'; items: readonly string[] }
  /** A choice of formats, side by side. */
  | { kind: 'chips'; items: readonly string[] }
  /** One choice in a column: round marks, or square ones to tick. */
  | {
      kind: 'choices'
      as: 'radio' | 'check'
      items: readonly string[]
      /** The one marked. */
      chosen: number
    }
  /** An app's bar along the bottom of the screen. */
  | { kind: 'tabs'; items: readonly string[] }
  /** A round search button (a magnifier), at the end of its line. */
  | { kind: 'search' }

/**
 * The one place to press: a word of the bank's menu bar, the share icon in
 * an app's top bar, or a piece of the screen (`item` for one entry of a menu, of the formats or of a choice).
 */
export type GuideRing =
  | { at: 'nav'; index: number }
  | { at: 'share' }
  | { at: 'body'; index: number; item?: number }

export interface GuideStep {
  /** The few words, before the quoted name. */
  say: string
  /** The bank's own name for what is pressed, shown quoted. */
  quote?: string
  /**
   * One quiet line under them: what to do when the button is missing, or
   * what surprises there. Short, 36 characters when the words take two lines.
   */
  hint?: string
  /** The words of the bank's menu bar on this screen; none in an app. */
  nav: readonly string[]
  /** The menu word whose part of the site is open, underlined. */
  open?: number
  /** The page's own title: a band across a site, the top bar of an app. */
  title?: string
  /** The share icon at the right of an app's top bar. */
  share?: true
  body: readonly GuidePiece[]
  ring: GuideRing
}

/**
 * Where a path comes from: a public page and the day it was read, or the
 * day someone holding an account there told it (no page to link then).
 */
export type GuideSource =
  | { url: string; site: string; readOn: string }
  | { toldOn: string }

/** One way to the file: the steps on the site, or the steps in the app. */
export interface GuidePath {
  place: GuidePlace
  /** What the file is: a CSV, unless the bank gives only its PDF there. */
  file?: 'pdf'
  steps: readonly GuideStep[]
  source: GuideSource
  /**
   * The day someone holding an account there followed the path to the file
   * (`YYYY-MM-DD`); null until then. Kept here for whoever maintains the
   * guides, never shown: « À confirmer », then « Pas encore testé », told
   * the owner nothing on the screen (2026-12-28). A
   * help page is not enough: the bank's own left a step out (the owner on
   * BoursoBank, 2026-12-28).
   */
  checkedOn: string | null
}

export interface BankGuide {
  id: string
  name: string
  /** Shown on the bank's disc while Capi carries no logo of it. */
  initials: string
  /** The bank's colour (`#rrggbb`), for the bar of its drawings. */
  color: string
  /** Its second colour, for the main button and the chosen format. */
  accent: string
  /** Behind a page's title (`title` of a step); its colour by default. */
  band?: string
  /** Its app's top bar, when it is not in the bank's colour. */
  appColor?: string
  /** Its site's top bar: in the bank's colour, or white (« light »). */
  menu: 'bar' | 'light'
  /** Other names an account's bank may carry, in plain lower case. */
  aliases: readonly string[]
  /**
   * The bank's own site, where one signs in: a plain link beside the steps
   * of the site's path (the owner, 2026-12-28), never fetched or framed.
   */
  site: { url: string; name: string }
  /**
   * The bank's app on the App Store, when it has one: on an iPhone,
   * « Ouvrir l'appli » beside the steps of the app's path opens that page,
   * whose own button opens the app. No bank publishes a link that opens its
   * app directly, and a guessed one would do nothing on a tap.
   */
  appStore?: string
  /**
   * One path per place the bank exports from, the site's first: the steps
   * differ between a bank's site and its app, so the place is chosen first,
   * before any step (the owner, 2026-12-28), for every bank, also one with a
   * single path (2026-12-29): the other place then leads to it.
   */
  paths: readonly GuidePath[]
}
