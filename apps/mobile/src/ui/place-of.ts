import type { ComponentRef } from 'react'
import type { View } from 'react-native'
import type { Place } from '#/lib/opening'

/** Where a view is in the window now; `null` when it is no longer drawn. */
export const placeOf = (
  view: ComponentRef<typeof View> | null,
): Promise<Place | null> =>
  new Promise((found) =>
    view
      ? view.measureInWindow((...[x, y, width, height]) =>
          found({ x, y, width, height }),
        )
      : found(null),
  )
