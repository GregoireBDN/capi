import type { Task } from './tasks-of'

/** About how tall a card is, by where it goes: enough to balance. */
const HEIGHT = { side: 430, main: 430, small: 320 } as const

type Placed = Pick<Task, 'key' | 'place'>

/**
 * The two columns of « À faire » on a computer (#1868): what is typed or
 * dropped on the left, the wide cards on the right, and the small ones where
 * they leave the page level: the first of them under the left column, the
 * others two by two under the wide ones.
 */
export function columnsOf<TTask extends Placed>(tasks: readonly TTask[]) {
  const of = (place: Placed['place']) =>
    tasks.filter((task) => task.place === place)
  const side = of('side')
  const wide = of('main')
  const small = of('small')
  const uneven = (moved: number) =>
    Math.abs(
      side.length * HEIGHT.side +
        moved * HEIGHT.small -
        wide.length * HEIGHT.main -
        Math.ceil((small.length - moved) / 2) * HEIGHT.small,
    )
  let moved = 0
  for (let count = 1; count <= small.length; count++)
    if (uneven(count) < uneven(moved)) moved = count
  return {
    left: [...side, ...small.slice(0, moved)],
    wide,
    pairs: small.slice(moved),
  }
}
