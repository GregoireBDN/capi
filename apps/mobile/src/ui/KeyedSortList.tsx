import { useState } from 'react'
import type { ComponentProps } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { ArrangeKey } from './ArrangeKey'
import { SortList } from './SortList'

/**
 * A `SortList` under its own `ArrangeKey`, at the end of a line above it:
 * for a list with no title to put the key by. The key, or a finger held on
 * a row, makes the rows tremble and move; the check ends it.
 */
export function KeyedSortList<T>(
  props: Omit<ComponentProps<typeof SortList<T>>, 'arranging' | 'onArrange'>,
) {
  const [arranging, setArranging] = useState(false)
  const movable = props.sortable !== false && props.items.length > 1
  return (
    <View style={{ gap: 8 }}>
      {movable && (
        <View style={{ alignItems: 'flex-end', paddingHorizontal: 3 }}>
          <ArrangeKey
            on={arranging}
            onPress={() => {
              haptic.key()
              setArranging(!arranging)
            }}
          />
        </View>
      )}
      <SortList
        {...props}
        arranging={arranging && movable}
        onArrange={movable ? () => setArranging(true) : undefined}
      />
    </View>
  )
}
