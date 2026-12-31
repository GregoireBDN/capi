import { createContext, useContext, useEffect, useId, useState } from 'react'
import type { ComponentRef } from 'react'
import type { View } from 'react-native'
import {
  measure,
  useAnimatedReaction,
  useAnimatedRef,
} from 'react-native-reanimated'
import type { AnimatedRef, SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { HeadFigure, PassedFigure } from '@capi/shared/head-figure'

type Box = ComponentRef<typeof View>

/** What a page gives to the figures on it, for its header to show one. */
export interface HeadWatch {
  /** The page, and how far it has moved. */
  page: AnimatedRef<Box>
  moved: SharedValue<number>
  /** Goes up when the figures have to be looked for again. */
  looks: SharedValue<number>
  /** The folded header's foot, from the page's top. */
  line: number
  /** A figure slid under the header, or came back in sight (null). */
  tell: (id: string, figure: PassedFigure | null) => void
  /** The page's own field did: its header draws it (`field`), or not. */
  join: (gone: boolean) => void
}

/** Null where there is no such header: a panel, the gallery. */
export const HeadWatchContext = createContext<HeadWatch | null>(null)

/**
 * Where the view that takes the ref stands on the page once it has slid
 * under the header, else null. Read as the page moves, on the phone's own
 * thread: only the passage is told.
 */
function useSlidUnder(watch: HeadWatch | null) {
  const ref = useAnimatedRef<Box>()
  const [at, setAt] = useState<number | null>(null)
  const page = watch?.page
  const moved = watch?.moved
  const looks = watch?.looks
  const line = watch?.line ?? 0
  useAnimatedReaction(
    () => {
      if (!page || !moved || !looks) return null
      if (looks.value < 0 || moved.value <= 0) return null
      const box = measure(ref)
      const around = measure(page)
      if (!box || !around) return null
      const foot = box.pageY - around.pageY + box.height
      return foot < line ? foot + moved.value : null
    },
    (next, before) => {
      if ((next === null) !== ((before ?? null) === null))
        scheduleOnRN(setAt, next)
    },
    [line, looks, moved, page],
  )
  return { ref, at }
}

/**
 * The page's header shows `figure` once the view that takes the ref has
 * slid under it (« Le chiffre te suit », #1838; the rule is
 * `@capi/shared/head-figure`).
 */
export function useHeadFigure(
  { value, name, leads }: HeadFigure,
  /** Off: this one is never shown in the header. */
  on = true,
) {
  const watch = useContext(HeadWatchContext)
  const { ref, at } = useSlidUnder(watch)
  const id = useId()
  const tell = watch?.tell
  useEffect(() => {
    if (!tell || !on || at === null) return
    tell(id, { at, value, name, leads })
    return () => tell(id, null)
  }, [tell, id, on, at, value, name, leads])
  return ref
}

/**
 * The page's own field (the home's « Demander à Capi », #1869): once the
 * view that takes the ref has slid under the header, the header draws its
 * small copy (`PageHeader`'s `field`) in place of its title.
 */
export function useHeadField() {
  const watch = useContext(HeadWatchContext)
  const { ref, at } = useSlidUnder(watch)
  const join = watch?.join
  const gone = at !== null
  useEffect(() => {
    if (!join || !gone) return
    join(true)
    return () => join(false)
  }, [join, gone])
  return ref
}

/** How much of the page's top its folded header covers, 0 without one. */
export function useHeadLine(): number {
  return useContext(HeadWatchContext)?.line ?? 0
}
