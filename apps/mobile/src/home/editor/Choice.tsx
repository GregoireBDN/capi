import { chosenFirst, chosenIds } from '@capi/shared/dashboard'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { KeyedSortList } from '#/ui/KeyedSortList'
import { moved } from '#/ui/SortList'
import { T } from '#/ui/T'
import { EyeKey } from './EyeKey'

export interface ChoiceItem {
  id: string
  name: string
  icon: LucideIcon
  color: string | null
  /** The colour itself under a white icon: an account. */
  solid?: boolean
}

export const ROW = 58

/**
 * Every item as a row with an eye. All eyes open in the usual order is
 * « all » (`null`, so a new account shows by itself); closing one, or moving
 * one (`sortable`), keeps the shown ones chosen, in the order of the list.
 */
export function Choice({
  items,
  value,
  sortable = false,
  onChange,
  onDragging,
}: {
  items: ChoiceItem[]
  value: string[] | null
  sortable?: boolean
  onChange: (value: string[] | null) => void
  onDragging: (dragging: boolean) => void
}) {
  const theme = useTheme()
  const shown = (id: string) => value === null || value.includes(id)
  const ordered = chosenFirst(items, value)
  return (
    <KeyedSortList
      items={ordered}
      keyOf={(item) => item.id}
      nameOf={(item) => item.name}
      height={ROW}
      sortable={sortable}
      onDragging={onDragging}
      onMove={(from, to) =>
        onChange(chosenIds(items, moved(ordered, from, to), shown))
      }
    >
      {(item) => (
        <>
          <View
            style={{
              flex: 1,
              gap: 12,
              paddingLeft: 12,
              flexDirection: 'row',
              alignItems: 'center',
              opacity: shown(item.id) ? 1 : 0.45,
            }}
          >
            <Disc
              icon={item.icon}
              color={item.color ?? theme.primary}
              solid={item.solid}
            />
            <T size={18} weight={500} numberOfLines={1} style={{ flex: 1 }}>
              {item.name}
            </T>
          </View>
          <View style={{ paddingRight: 6 }}>
            <EyeKey
              name={item.name}
              shown={shown(item.id)}
              onChange={() =>
                onChange(
                  chosenIds(items, ordered, (id) =>
                    id === item.id ? !shown(id) : shown(id),
                  ),
                )
              }
            />
          </View>
        </>
      )}
    </KeyedSortList>
  )
}
