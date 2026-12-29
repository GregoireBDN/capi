/** The geometry of bars a month, the web's and the phone app's. */

/** The column under a finger at `x`. */
export function columnAt(x: number, count: number, width: number) {
  return Math.min(
    count - 1,
    Math.max(0, Math.floor((x / (width || 1)) * count)),
  )
}

/** The bars' top and height around the zero line, negatives below it. */
export function barScale(values: number[], height: number) {
  const high = Math.max(0, ...values)
  const low = Math.min(0, ...values)
  const unit = height / (high - low || 1)
  return {
    zero: high * unit,
    bar: (value: number) => ({
      top: (high - Math.max(value, 0)) * unit,
      height: Math.abs(value) * unit,
    }),
  }
}

/** Narrower than this, a month's name under each bar would meet the next. */
const NAME_WIDTH = 34

/** One name every so many bars, for `count` bars over `width`. */
export function namedEvery(count: number, width: number): number {
  if (!(width > 0)) return 1
  return Math.max(1, Math.ceil((NAME_WIDTH * count) / width))
}
