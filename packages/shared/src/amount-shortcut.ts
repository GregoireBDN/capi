import type { PanelFact } from './panel-facts'
import { formatBudgetAmount } from './money'

/**
 * The one key under a money panel's big figure: it puts an amount already
 * known in the figure's place, and says all of it (the owner, 2026-12-29:
 * « juste un bouton […], qu'on comprenne bien ce qu'il fasse »).
 */
export interface AmountShortcut {
  /** « Prendre le maximum : 900 € ». */
  label: string
  /** What the figure becomes, in cents. */
  cents: number
  /** The figure is the one it put: the key is filled. */
  on: boolean
  disabled: boolean
}

function shortcut(does: string, cents: number, on: boolean): AmountShortcut {
  const some = cents > 0
  return {
    label: some ? `${does}\u00a0: ${formatBudgetAmount(cents)}` : does,
    cents,
    on: some && on,
    disabled: !some,
  }
}

/** The key's text: smaller only when it is wider than its place. */
export const SHORTCUT_SIZE = 17

/** Its text on one line, in its own size: read off Instrument Sans. */
export function shortcutWidth(label: string): number {
  return label.length * 0.5
}

/** The most an amount can be: there, or null until it is known. */
export interface AmountLimit {
  cents: number | null
  /** The account it is on. */
  where?: string
}

/**
 * « Ajouter », « Retirer », « Déplacer »: all there is to take, on the
 * account or in the envelope. Dimmed when there is nothing: the card keeps
 * its height.
 */
export function takeMost(
  { cents }: AmountLimit,
  typed: number | null,
): AmountShortcut {
  const most = Math.max(0, cents ?? 0)
  return shortcut('Prendre le maximum', most, typed === most)
}

/**
 * « Chaque mois »: what was moved to savings in the last complete month,
 * which the plan follows until an amount is set. null when it follows it
 * already, or nothing was moved. `followed`: the owner has just taken it.
 */
export function retakeLastMonth(
  plan: { monthlyIsTarget: boolean; lastMoved: { movedCents: number } | null },
  followed: boolean,
): AmountShortcut | null {
  const cents = plan.lastMoved?.movedCents ?? 0
  if (!plan.monthlyIsTarget || cents <= 0) return null
  return shortcut('Reprendre le mois dernier', cents, followed)
}

/**
 * A budget or an income: what the last full months were, on average. Dimmed
 * until it is read (undefined), so the card keeps its height; none when there
 * is no usual amount.
 */
export function asUsual(
  usualCents: number | null | undefined,
  typed: number | null,
): AmountShortcut | null {
  if (usualCents === undefined) return shortcut('Comme d’habitude', 0, false)
  if (!usualCents || usualCents < 0) return null
  return shortcut('Comme d’habitude', usualCents, typed === usualCents)
}

/**
 * « Réduire »: all that is still missing, from this envelope, or as much as
 * it holds.
 */
export function takeMissing(cut: {
  heldCents: number
  /** Taken from this envelope so far. */
  cutCents: number
  /** Still to find. */
  leftCents: number
}): AmountShortcut {
  const all = cut.cutCents + cut.leftCents
  const cents = Math.min(all, cut.heldCents)
  return shortcut(
    all > cut.heldCents ? 'Prendre le maximum' : 'Prendre ce qui manque',
    cents,
    cut.cutCents === cents,
  )
}

/** More is typed than there is to take. */
export function overLimit(
  typed: number | null,
  most: AmountLimit | undefined,
): boolean {
  if (!most || most.cents === null || typed === null) return false
  return typed > most.cents
}

/**
 * The card's facts, their last line turned to « Au plus sur Livret A 900 € »
 * when more is typed: the limit takes the place of a result that can't be, so
 * the card neither grows nor empties.
 */
export function factsWithin(
  facts: readonly PanelFact[],
  typed: number | null,
  most: AmountLimit | undefined,
): readonly PanelFact[] {
  if (!most || !overLimit(typed, most)) return facts
  return [
    ...facts.slice(0, -1),
    {
      label: most.where ? `Au plus sur ${most.where}` : 'Au plus',
      value: formatBudgetAmount(Math.max(0, most.cents ?? 0)),
      wrong: true,
    },
  ]
}
