import type { FigureSlice } from './figure-bar'
import { formatCents } from './money'
import { divideHalfEven } from './shares'
import { stepWords } from './step-keys'
import type { StepKeys } from './step-keys'

/**
 * The usual share of #1879 (« 60-40 »): the categories shared with someone,
 * each at its own part, set once. Parts are basis points (4000 = 40 %),
 * theirs; what is left is the owner's. The web and the phone app say the same.
 */

/** The whole of an expense. */
export const WHOLE_BPS = 10_000
/** Half, until said otherwise. */
export const HALF_BPS = 5_000
/** What a tap on − or + changes. */
export const SHARE_STEP_BPS = 500

/** One person's part of a shared category, as the API says it. */
export interface CategoryPart {
  contactId: string
  contactName: string
  bps: number
  /** The first day it counts, `YYYY-MM-DD`. */
  from: string
}

/** A category shared with one person or several. */
export interface SharedCategory<
  TCategory extends { id: string } = { id: string },
> {
  category: TCategory
  parts: readonly CategoryPart[]
  ownBps: number
}

const PERCENT = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 })

/** « 40 % ». */
export const percentText = (bps: number) =>
  `${PERCENT.format(bps / 100)}\u00a0%`

/** « 60-40 », the owner first. */
export const splitText = (ownBps: number, parts: readonly { bps: number }[]) =>
  [ownBps, ...parts.map((part) => part.bps)]
    .map((bps) => PERCENT.format(bps / 100))
    .join('-')

/** A subscription's own share, as a part of each charge: a whole percent. */
export function chargeBps(
  share: { bps: number | null; amountCents: number | null },
  chargeCents: number,
): number {
  if (share.bps !== null) return share.bps
  if (chargeCents <= 0) return 0
  const percent = Math.round(((share.amountCents ?? 0) * 100) / chargeCents)
  return Math.min(percent, 100) * 100
}

/** The followed subscriptions `contactId` pays a part of, on their own. */
export const itemsSharedWith = <
  TItem extends {
    status: string
    ended: boolean
    typicalAmountCents: number
    share: {
      contactId: string
      bps: number | null
      amountCents: number | null
    } | null
  },
>(
  items: readonly TItem[],
  contactId: string,
): { item: TItem; bps: number }[] =>
  items.flatMap((item) => {
    const { share, status, ended } = item
    if (status !== 'confirmed' || ended || share?.contactId !== contactId)
      return []
    return [{ item, bps: chargeBps(share, item.typicalAmountCents) }]
  })

/** One step more or less, on a round step, never over `max`. */
export function stepShare(bps: number, by: 1 | -1, max = WHOLE_BPS): number {
  const next =
    by === 1
      ? Math.floor(bps / SHARE_STEP_BPS + 1) * SHARE_STEP_BPS
      : Math.ceil(bps / SHARE_STEP_BPS - 1) * SHARE_STEP_BPS
  return Math.min(Math.max(next, SHARE_STEP_BPS), max)
}

/** The − and + of a person's part. */
export function shareSteps(
  bps: number,
  name: string,
  max = WHOLE_BPS,
): Pick<StepKeys, 'less' | 'more'> {
  const words = stepWords(percentText(SHARE_STEP_BPS), `pour ${name}`)
  return {
    less: { label: words.less, off: bps <= Math.min(SHARE_STEP_BPS, max) },
    more: { label: words.more, off: bps >= max },
  }
}

/** The owner in a bar, as in every other one. */
const ME = 'Toi'

/** The bar under the part: the owner's, then each person's. */
export function percentSlices(
  ownBps: number,
  parts: readonly { name: string; bps: number }[],
): FigureSlice[] {
  return [
    { size: ownBps, text: `${ME} ${percentText(ownBps)}`, mine: true },
    ...parts.map(({ name, bps }) => ({
      size: bps,
      text: `${name} ${percentText(bps)}`,
      mine: true,
      owe: true,
    })),
  ].filter((slice) => slice.size > 0)
}

/** The same bar on one expense, in euros. */
export function amountSlices(
  totalCents: number,
  parts: readonly { name: string; amountCents: number }[],
): FigureSlice[] {
  const mine =
    totalCents - parts.reduce((sum, { amountCents }) => sum + amountCents, 0)
  return [
    { size: mine, text: `${ME} ${formatCents(mine)}`, mine: true },
    ...parts.map(({ name, amountCents }) => ({
      size: amountCents,
      text: `${name} ${formatCents(amountCents)}`,
      mine: true,
      owe: true,
    })),
  ].filter((slice) => slice.size > 0)
}

/** What a bar says to readers. */
export const slicesLabel = (slices: readonly FigureSlice[]) =>
  slices.map(({ text }) => text).join(', ')

/** What `parts` make of an expense, as the API does it: together, their sum. */
export function amountsOf(
  totalCents: number,
  parts: readonly { bps: number }[],
): number[] {
  let rates = 0
  let given = 0
  return parts.map(({ bps }) => {
    rates += bps
    const part = divideHalfEven(totalCents * rates, WHOLE_BPS) - given
    given += part
    return part
  })
}

/** The part of `contactId` in a category; undefined when not shared. */
export const partOfPerson = (shared: SharedCategory, contactId: string) =>
  shared.parts.find((part) => part.contactId === contactId)

/** The categories shared with a person. */
export const sharedWith = <TShared extends SharedCategory>(
  shared: readonly TShared[],
  contactId: string,
): TShared[] =>
  shared.filter((one) => partOfPerson(one, contactId) !== undefined)

/** The most a person can have of a category, what the others have aside. */
export function roomInCategory(
  shared: SharedCategory | undefined,
  contactId: string,
): number {
  const others = (shared?.parts ?? []).filter(
    (part) => part.contactId !== contactId,
  )
  return WHOLE_BPS - others.reduce((sum, { bps }) => sum + bps, 0)
}

/** The categories not to offer: already theirs, or wholly the others'. */
export const takenCategories = <TShared extends SharedCategory<{ id: string }>>(
  shared: readonly TShared[],
  contactId: string,
): string[] =>
  shared
    .filter(
      (one) =>
        partOfPerson(one, contactId) || roomInCategory(one, contactId) <= 0,
    )
    .map(({ category }) => category.id)

/** Someone's part of a category being set: where it starts, and its room. */
export function categoryPartDraft(
  shared: SharedCategory | undefined,
  { id, usualShareBps }: { id: string; usualShareBps: number },
) {
  const mine = shared && partOfPerson(shared, id)
  const max = roomInCategory(shared, id)
  return {
    /** They have a part already. */
    set: mine !== undefined,
    max,
    /** Their part as stored, else the last one set with them, if it fits. */
    start: mine?.bps ?? Math.min(usualShareBps, max),
    others: (shared?.parts ?? [])
      .filter((part) => part.contactId !== id)
      .map((part) => ({ name: part.contactName, bps: part.bps })),
    /** What it does, under the bar: a part changed never counts before. */
    words: mine
      ? 'À partir de la prochaine dépense'
      : 'Toutes les dépenses, dès ce mois-ci',
  }
}

/**
 * What to send so that a person has `bps` of a category, or no part any more
 * (null), the others unchanged.
 */
export function categoryPartsBody(
  shared: SharedCategory | undefined,
  contactId: string,
  bps: number | null,
): { contactId: string; bps: number }[] {
  const others = (shared?.parts ?? [])
    .filter((part) => part.contactId !== contactId)
    .map((part) => ({ contactId: part.contactId, bps: part.bps }))
  return bps === null ? others : [...others, { contactId, bps }]
}
