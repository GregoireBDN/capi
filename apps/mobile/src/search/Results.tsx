import { useMemo } from 'react'
import { View } from 'react-native'
import { searchEverything } from '@capi/shared/search-everything'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import type { SearchEntry } from './entries'

export type Row = Omit<SearchEntry, 'kind' | 'color'>

/** What a row shows. */
type Listed = Pick<Row, 'id' | 'name' | 'mark' | 'detail'>

interface Group<T extends Listed = Row> {
  key: string
  label: string
  rows: readonly T[]
}

const ROW = 56

/** What is typed finds, by kind: pages first, operations last. */
export function useGroups(
  typed: string,
  entries: readonly SearchEntry[],
  operations: Row[],
): Group[] {
  return useMemo<Group[]>(() => {
    if (typed.trim() === '') return []
    const found: Group[] = searchEverything(entries, typed).map((group) => ({
      key: group.kind,
      label: group.label,
      rows: group.items,
    }))
    if (operations.length > 0) {
      found.push({ key: 'operation', label: 'Opérations', rows: operations })
    }
    return found.filter((group) => group.rows.length > 0)
  }, [entries, operations, typed])
}

/** The results under a small title per kind (#1570, « Liste par groupes »). */
export function Results<T extends Listed>({
  groups,
  onOpen,
  none = 'Rien à ce nom. Envoyez pour demander.',
}: {
  groups: readonly Group<T>[]
  onOpen: (row: T) => void
  /** When nothing is found. */
  none?: string
}) {
  const theme = useTheme()
  if (groups.length === 0)
    return (
      <T
        size={16.5}
        color={theme.muted}
        style={{ textAlign: 'center', paddingVertical: 40 }}
      >
        {none}
      </T>
    )
  return groups.map((group) => (
    <View key={group.key}>
      <T
        size={14.5}
        weight={600}
        color={theme.muted}
        accessibilityRole="header"
        style={{ paddingHorizontal: 8, paddingTop: 14, paddingBottom: 4 }}
      >
        {group.label}
      </T>
      {group.rows.map((row) => (
        <ResultRow key={row.id} row={row} onOpen={() => onOpen(row)} />
      ))}
    </View>
  ))
}

/** A result: its disc, its name, a few words or a figure at the end. */
function ResultRow({ row, onOpen }: { row: Listed; onOpen: () => void }) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityLabel={row.detail ? `${row.name}, ${row.detail}` : row.name}
      onPress={onOpen}
      style={{
        minHeight: ROW,
        paddingHorizontal: 8,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {row.mark}
      <T
        size={18}
        weight={600}
        numberOfLines={1}
        style={{ flexShrink: 1, flexGrow: 1 }}
      >
        {row.name}
      </T>
      {row.detail && (
        <T
          size={15}
          color={theme.muted}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flexShrink: 0 }}
        >
          {row.detail}
        </T>
      )}
    </Press>
  )
}
