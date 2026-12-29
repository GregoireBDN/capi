import {
  LEADING_DAY,
  readDayHeader,
  readNumericDay,
} from '#/common/printed/printed-days'

/**
 * The text iOS reads from a screenshot of a bank app (#1020), turned into
 * payments: day headers (« Aujourd'hui », « Mardi 15 décembre »), then for
 * each operation its label and its amount, on one line (`CARREFOUR -23,45
 * €`) or on two. Pure: no I/O and no logging (the text is private). Nothing
 * here parses a number: amounts stay text, read to cents later
 * (`readCapturedAmount`), never through a float.
 */

/** A payment read from an image, in the capture's terms. */
interface ReadPayment {
  day: string
  /** What was paid, as written (`23,45`); a leading `-` is money in. */
  amount: string
  /** ISO code. */
  currency: string
  merchant: string
}

/** What an image's text gave: its payments and the parts not understood. */
export interface ImageReading {
  payments: ReadPayment[]
  /** Lines or reasons that gave no payment, to show the owner. */
  unreadable: string[]
}

const SIGN = String.raw`[+\-−–]`
const NUMBER = String.raw`\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?`
const CURRENCY = String.raw`€|eur\b|euros?\b`

/** A line that is an amount alone (`-23,45 €`, `+ 1 850,00`). */
const AMOUNT_LINE = new RegExp(
  String.raw`^(?<sign>${SIGN})?\s*(?:€\s*)?(?<number>${NUMBER})\s*(?<currency>${CURRENCY})?$`,
  'iu',
)
/** A label followed by its amount on the same line. */
const INLINE_LINE = new RegExp(
  String.raw`^(?<label>.*\p{L}.*?)\s+(?<sign>${SIGN})?\s*(?<number>${NUMBER})\s*(?<currency>${CURRENCY})?$`,
  'iu',
)

/** The app's own words: balances, titles, buttons, the clock. */
const CHROME =
  /^(?:solde|disponible|[àa] venir|en attente|en cours|op[ée]rations?|mes comptes|comptes?\b|livret|historique|rechercher|filtrer|voir|tout voir|d[ée]penses|revenus)\b/iu
const CLOCK = /^\d{1,2}[:h]\d{2}$/u
/** Lines under an operation: how it was paid, or its state. */
const SUBLINE =
  /^(?:carte\b|cb\b|paiement|pr[ée]l[èe]vement|virement|retrait|en attente|[àa] venir|\d{1,2}[/.]\d{1,2})/iu

/** Longer lines are paragraphs, not operations (and stay cheap to read). */
const LINE_MAX = 200

/** Operations one image may give: the most one capture call takes. */
export const IMAGE_PAYMENTS_MAX = 20

type Item =
  | { kind: 'label'; text: string }
  | { kind: 'amount'; sign: string; number: string; raw: string }
  | { kind: 'pair'; label: string; sign: string; number: string }

interface Section {
  day: string
  items: Item[]
}

interface Pair {
  day: string
  label: string
  sign: string
  number: string
}

const spaces = (text: string) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim()

/** A label has three letters at least: « XQ » is a misread, not a shop. */
const hasLetters = (text: string) => (text.match(/\p{L}/gu) ?? []).length >= 3

/** An amount of a bank app shows its cents or a currency. */
const isMoney = (groups: Record<string, string | undefined>) =>
  /[.,]\d{2}$/.test(groups.number ?? '') || groups.currency !== undefined

const signOf = (sign: string | undefined) =>
  sign === undefined ? '' : sign === '+' ? '+' : '-'

/** One line as an item, or null when it carries nothing. */
function itemOf(line: string): Item | null {
  const alone = AMOUNT_LINE.exec(line)
  if (alone?.groups && isMoney(alone.groups)) {
    const { sign, number } = alone.groups
    return { kind: 'amount', sign: signOf(sign), number, raw: line }
  }
  const inline = INLINE_LINE.exec(line)
  if (inline?.groups && isMoney(inline.groups)) {
    const { label, sign, number } = inline.groups
    if (!CHROME.test(label) && hasLetters(label)) {
      return { kind: 'pair', label: spaces(label), sign: signOf(sign), number }
    }
  }
  return hasLetters(line) ? { kind: 'label', text: line } : null
}

/** What a line of the screen is, before it joins its day. */
type Read =
  | { kind: 'day'; day: string }
  | { kind: 'skip'; then?: 'amount' }
  | { kind: 'item'; day: string | null; item: Item | null }

function readLine(line: string, today: string, unreadable: string[]): Read {
  const header = readDayHeader(line, today)
  if (header === undefined) unreadable.push(line)
  if (header !== null)
    return header ? { kind: 'day', day: header } : { kind: 'skip' }
  if (CLOCK.test(line)) return { kind: 'skip' }
  // « Solde » then its amount on the next line.
  if (CHROME.test(line) && !INLINE_LINE.test(line)) {
    return { kind: 'skip', then: 'amount' }
  }
  const leading = LEADING_DAY.exec(line)?.groups
  const day = (leading && readNumericDay(leading.date, today)) || null
  return {
    kind: 'item',
    day,
    item: itemOf(day && leading ? leading.rest : line),
  }
}

/** Splits the screen into days, leaving out the app's own words. */
function sectionsOf(
  lines: readonly string[],
  today: string,
  unreadable: string[],
): Section[] {
  const sections: Section[] = [{ day: today, items: [] }]
  let skipAmount = false
  for (const line of lines) {
    const read = readLine(line, today, unreadable)
    const skipping = skipAmount
    skipAmount = read.kind === 'skip' && read.then === 'amount'
    if (read.kind === 'day') sections.push({ day: read.day, items: [] })
    if (read.kind !== 'item') continue
    if (read.day) sections.push({ day: read.day, items: [] })
    if (!read.item || (skipping && read.item.kind === 'amount')) continue
    sections[sections.length - 1].items.push(read.item)
  }
  // Before the first day header, a screen shows the account, not payments.
  return sections.length > 1 ? sections.slice(1) : sections
}

const pairOf = (
  section: Section,
  { label, sign, number }: Extract<Item, { kind: 'pair' }>,
): Pair => ({ day: section.day, label, sign, number })

/** Labels then amounts, each in its own column: paired in order. */
function pairColumns(section: Section, unreadable: string[]): Pair[] {
  const pairs: Pair[] = []
  const labels: string[] = []
  const amounts: Extract<Item, { kind: 'amount' }>[] = []
  for (const item of section.items) {
    if (item.kind === 'pair') pairs.push(pairOf(section, item))
    else if (item.kind === 'label') {
      if (!SUBLINE.test(item.text)) labels.push(item.text)
    } else amounts.push(item)
  }
  if (labels.length !== amounts.length) {
    unreadable.push(...labels, ...amounts.map((a) => a.raw))
    return pairs
  }
  return [
    ...pairs,
    ...amounts.map((amount, i) => ({
      day: section.day,
      label: spaces(labels[i]),
      sign: amount.sign,
      number: amount.number,
    })),
  ]
}

/**
 * Each label beside its amount: an amount takes the closest label above
 * it that is not a line under an operation (« Paiement par carte »).
 */
function pairRows(section: Section, unreadable: string[]): Pair[] {
  const pairs: Pair[] = []
  let pending: string[] = []
  for (const item of section.items) {
    if (item.kind === 'label') {
      pending.push(item.text)
      continue
    }
    if (item.kind === 'pair') {
      pairs.push(pairOf(section, item))
    } else {
      const label =
        [...pending].reverse().find((text) => !SUBLINE.test(text)) ??
        pending.at(-1)
      if (label) {
        pairs.push({
          day: section.day,
          label: spaces(label),
          sign: item.sign,
          number: item.number,
        })
      } else unreadable.push(item.raw)
    }
    pending = []
  }
  return pairs
}

/** Whether two amounts follow each other: the screen was read by column. */
const byColumns = (items: readonly Item[]) =>
  items.some(
    (item, i) => item.kind === 'amount' && items[i + 1]?.kind === 'amount',
  )

/**
 * The payments of a bank app screen. A sign decides the direction: when
 * the screen writes its debits with `-`, an amount without sign is money
 * in; when it writes none, only `+` is money in.
 */
export function readBankScreen(text: string, today: string): ImageReading {
  const unreadable: string[] = []
  const lines = text
    .split(/\r?\n/)
    .map(spaces)
    .filter((line) => line !== '' && line.length <= LINE_MAX)
  const pairs = sectionsOf(lines, today, unreadable).flatMap((section) =>
    byColumns(section.items)
      ? pairColumns(section, unreadable)
      : pairRows(section, unreadable),
  )
  const minusShown = pairs.some((pair) => pair.sign === '-')
  const payments = pairs.map((pair): ReadPayment => {
    const paid = pair.sign === '-' || (!minusShown && pair.sign !== '+')
    const number = spaces(pair.number)
    return {
      day: pair.day,
      amount: paid ? number : `-${number}`,
      currency: 'EUR',
      merchant: pair.label,
    }
  })
  unreadable.push(
    ...payments
      .slice(IMAGE_PAYMENTS_MAX)
      .map((payment) => `${payment.merchant} ${payment.amount}`),
  )
  return { payments: payments.slice(0, IMAGE_PAYMENTS_MAX), unreadable }
}
