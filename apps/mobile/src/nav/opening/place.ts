import type { ViewInstance } from 'react-native'

/**
 * Where the sign-in screen draws the name, in the window: the opening's
 * word goes there and the screen's own takes over, with no jump.
 */
export interface Place {
  x: number
  y: number
  width: number
  height: number
}

/** Where `view` is in the window, once it is laid out. */
export function placeOf(
  view: ViewInstance | null,
  tell: (place: Place) => void,
) {
  view?.measureInWindow((...box) =>
    tell({ x: box[0], y: box[1], width: box[2], height: box[3] }),
  )
}

let place: Place | null = null
const listeners = new Set<() => void>()

export const wordPlace = {
  get: () => place,
  set(next: Place | null) {
    place = next
    listeners.forEach((listener) => listener())
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

let playing = false

/** While the opening plays, the page's own name stays out: one word, not two. */
export const openingWord = {
  get: () => playing,
  set(next: boolean) {
    playing = next
    listeners.forEach((listener) => listener())
  },
  subscribe: wordPlace.subscribe,
}
