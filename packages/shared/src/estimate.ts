/**
 * An envelope's estimate line by line (#940): its draft, its margin and
 * what « Enregistrer » sends. The web and the phone read the same rules.
 */

/** A tap on − / + moves a line by 10 €; the margin by 5 %. */
export const LINE_STEP_CENTS = 1_000
export const MARGIN_STEP_BP = 500
export const MARGIN_MAX_BP = 5_000
export const LINE_LABEL_MAX = 60

/** How many colours the lines turn through, in their order. */
export const LINE_COLOR_COUNT = 8
export const lineColorIndex = (index: number) => index % LINE_COLOR_COUNT

export interface EstimateLineInput {
  /** The line it changes, keeping the expenses paid for it. */
  id?: string
  label: string
  icon?: string | null
  amountCents: number
}

export interface EstimateDraft {
  lines: EstimateLineInput[]
  /** Basis points; null = none. */
  marginBp: number | null
}

/** What the rules read of a stored estimate. */
interface StoredEstimate<TLine> {
  lines: readonly TLine[]
  marginBp: number | null
}

export function draftOf(
  estimate: StoredEstimate<Required<EstimateLineInput>> | null,
): EstimateDraft {
  return {
    lines: (estimate?.lines ?? []).map(({ id, label, icon, amountCents }) => ({
      id,
      label,
      icon,
      amountCents,
    })),
    marginBp: estimate?.marginBp ?? null,
  }
}

/** The lines' sum, without the margin. */
export const linesCents = (draft: EstimateDraft) =>
  draft.lines.reduce((sum, line) => sum + line.amountCents, 0)

/** The margin in cents, rounded like the database (half away from zero). */
export function marginCents(draft: EstimateDraft): number {
  return Math.round((linesCents(draft) * (draft.marginBp ?? 0)) / 10_000)
}

/** Lines from the largest amount down, each keeping its colour (#940). */
export function linesByAmount<TLine extends { amountCents: number }>(estimate: {
  lines: readonly TLine[]
}) {
  return estimate.lines
    .map((line, index) => ({ line, index }))
    .sort(
      (a, b) => b.line.amountCents - a.line.amountCents || a.index - b.index,
    )
}

/** How far a line is paid, 0 to 1. */
export function linePaidRatio(line: {
  amountCents: number
  paidCents: number
}): number {
  if (line.amountCents <= 0) return 0
  return Math.min(Math.max(line.paidCents / line.amountCents, 0), 1)
}

/** Why a line cannot be saved: its name, its amount. */
export function lineErrors(label: string, cents: number | null) {
  return {
    label: label.trim() === '' ? 'Indiquez un nom.' : null,
    amount: cents === null || cents <= 0 ? 'Indiquez un montant.' : null,
  }
}

/** The draft with a line put at `index`, or added last when it is null. */
export function withLine(
  draft: EstimateDraft,
  index: number | null,
  line: EstimateLineInput,
): EstimateDraft {
  return {
    ...draft,
    lines:
      index === null
        ? [...draft.lines, line]
        : draft.lines.map((own, at) => (at === index ? line : own)),
  }
}

export function withoutLine(
  draft: EstimateDraft,
  index: number,
): EstimateDraft {
  return { ...draft, lines: draft.lines.filter((_, at) => at !== index) }
}

/** One step of the margin, kept between none and 50 %. */
export function stepMargin(bp: number, direction: 1 | -1): number {
  return Math.min(MARGIN_MAX_BP, Math.max(0, bp + direction * MARGIN_STEP_BP))
}

/** What is sent: no margin without a line. */
export function estimateBody(draft: EstimateDraft): EstimateDraft {
  return {
    lines: draft.lines,
    marginBp: draft.lines.length > 0 ? draft.marginBp : null,
  }
}

/** What « Déjà payé » names for a line: its one expense, or how many. */
export function paidBy(
  payments: readonly { label: string; paidCents: number }[],
): string | null {
  if (payments.length === 0) return null
  return payments.length === 1
    ? payments[0].label
    : `${payments.length} dépenses`
}

/** What « Valider » changes of the expenses ticked for a line. */
export function tickChanges(
  counted: readonly string[],
  ticked: ReadonlySet<string>,
) {
  return {
    add: [...ticked].filter((id) => !counted.includes(id)),
    remove: counted.filter((id) => !ticked.has(id)),
  }
}
