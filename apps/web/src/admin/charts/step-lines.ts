import type { Reading, Tester } from '@capi/shared/usage-reading'
import { STUCK } from './paint'

/** Why a line ends where it does. */
export type End = 'on' | 'refused' | 'away' | 'stuck'

export const ENDS: Record<End, { name: string; color: string }> = {
  on: { name: 'Avance', color: 'var(--primary)' },
  refused: {
    name: 'Refuse d’être compté',
    color: 'color-mix(in oklab, var(--foreground) 60%, var(--card))',
  },
  away: {
    name: 'Absent',
    color: 'color-mix(in oklab, var(--muted-foreground) 42%, var(--card))',
  },
  stuck: { name: 'Bloqué', color: STUCK },
}
/** Same step: the ones going on first, the blocked ones last. */
export const END_ORDER = Object.keys(ENDS) as End[]

/** Read from the step they have not reached: blocked, too soon, or gone. */
function endOf(t: Tester, steps: readonly Reading[]): End {
  if (t.step === steps.length) return 'on'
  if (t.stop) return 'stuck'
  const next = steps[t.step]
  if (next.refused.includes(t)) return 'refused'
  return next.early.includes(t) || next.recent.includes(t) ? 'on' : 'away'
}

export interface Line {
  tester: Tester
  end: End
  path: string
  /** Where the person stands. */
  tip: readonly [number, number]
}

const TOP = 26
/** From this width on, each name is written beside its bead. */
const WIDE = 640

export const reached = (people: readonly Tester[], step: number) =>
  people.filter((t) => t.step >= step).length

/** What fits: the room of a line, its thickness, the size of a bead. */
function sizesOf(count: number, wide: boolean) {
  const pitch = Math.max(9, Math.min(wide ? 22 : 17, 210 / count))
  return {
    pitch,
    thick: Math.min(8, pitch * 0.42),
    bead: count > 12 ? 24 : wide ? 32 : 26,
  }
}

/** Where a line leaves the bundle and where its bead stands, in steps. */
function turnOf(step: number, wide: boolean) {
  if (!wide) return { bend: -0.3, tip: 0.26 }
  return { bend: -0.4, tip: step === 4 ? -0.12 : 0.08 }
}

/**
 * One line a person, from the left: it runs through every step reached and
 * leaves the bundle where the person stopped.
 */
export function layLines(
  people: readonly Tester[],
  steps: readonly Reading[],
  width: number,
) {
  const wide = width >= WIDE
  const gap = width / (steps.length + 1)
  const at = [0, ...steps].map((_, k) => (k + 0.5) * gap)
  const { pitch, thick, bead } = sizesOf(people.length, wide)
  const sorted = people
    .map((tester) => ({ tester, end: endOf(tester, steps) }))
    .sort(
      (a, b) =>
        b.tester.step - a.tester.step ||
        END_ORDER.indexOf(a.end) - END_ORDER.indexOf(b.end),
    )
  const lines = sorted.map(({ tester, end }, slot): Line => {
    const { step } = tester
    const place = slot - reached(people, step + 1)
    const under =
      step === steps.length
        ? TOP - 4
        : TOP + reached(people, step + 1) * pitch + bead * 0.62
    const from = TOP + slot * pitch
    const to = under + place * (bead + 6)
    const turn = turnOf(step, wide)
    const bend = at[step] + gap * turn.bend
    const tip = at[step] + gap * turn.tip
    const half = (bend + tip) / 2
    return {
      tester,
      end,
      path: `M0 ${from}H${bend}C${half + 4} ${from} ${half - 4} ${to} ${tip} ${to}`,
      tip: [tip, to],
    }
  })
  const lowest = Math.max(
    TOP + (people.length - 1) * pitch,
    ...lines.map((line) => line.tip[1]),
  )
  return {
    lines,
    at,
    gap,
    wide,
    bead,
    thick,
    /** What the finger needs around a line. */
    grab: Math.max(pitch, 14),
    height: lowest + bead / 2 + 16,
  }
}
