/** One box of a line: its colour, none when it is not reached. */
export interface Step {
  color: string | null
}

const BLUE = 'var(--primary)'

/** A box a person: `people` of them full, out of `base`. */
export const peopleSteps = (
  people: number,
  base: number,
  color = BLUE,
): Step[] =>
  Array.from({ length: base }, (_, i) => ({ color: i < people ? color : null }))
