import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Search } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  SEARCH_GROUP_LIMIT,
  SEARCH_OPERATIONS_FROM,
  SEARCH_OPERATIONS_SHOWN,
  SEARCH_PAUSE_MS,
  searchEverything,
} from '@capi/shared/search-everything'
import { transactionsControllerList } from '#/api/sdk.gen'
import { haptic } from '#/lib/haptics'
import { dataOf } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { setSearch } from '#/operations/search'
import { Press } from '#/ui/Press'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T, TIGHT_TEXT } from '#/ui/T'
import { operationEntry, useSearchEntries } from './entries'
import type { SearchEntry } from './entries'

type Row = Omit<SearchEntry, 'kind'>

interface Group {
  key: string
  label: string
  rows: Row[]
}

const FIELD = 52
const ROW = 56
/** The field's own strip at the top of the panel, under the grabber. */
const HEAD_TOP = 22
const HEAD = HEAD_TOP + FIELD + 4

/** `value` once it has stopped changing for the pause. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

/**
 * The operations whose label holds what is typed, newest first, every
 * month, through the search Opérations uses: labels stay under the user's
 * key and the words never reach a log.
 */
function useOperations(typed: string): Row[] {
  const theme = useTheme()
  const q = useSettled(typed.trim())
  const found = useQuery({
    queryKey: ['search', 'operations', q],
    queryFn: () =>
      dataOf(
        transactionsControllerList<true>({
          query: {
            q,
            sort: 'date_desc',
            page: 1,
            limit: SEARCH_OPERATIONS_SHOWN,
          },
        }),
      ),
    enabled: q.length >= SEARCH_OPERATIONS_FROM,
    placeholderData: keepPreviousData,
    staleTime: 0,
  })
  if (typed.trim().length < SEARCH_OPERATIONS_FROM) return []
  return (found.data?.items ?? []).map((item) => operationEntry(item, theme))
}

/** Leaves the panel for what the row names. */
function open(row: Row) {
  haptic.open()
  router.back()
  if (row.operations) setSearch(row.operations)
  router.push(row.href)
}

/**
 * The search that finds anything (#1570, the owner's « Liste par groupes »,
 * 2026-12-27), the web's own: one field, the results under a small title
 * per kind, pages first, operations last. Opened by the magnifier beside
 * the eye, on every page.
 */
export function SearchPanel() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [typed, setTyped] = useState('')
  const entries = useSearchEntries()
  const operations = useOperations(typed)

  const groups = useMemo<Group[]>(() => {
    // Nothing typed: the first pages, a way to any of them in one tap.
    if (typed.trim() === '') {
      const pages = entries
        .filter((entry) => entry.kind === 'page')
        .slice(0, SEARCH_GROUP_LIMIT + 1)
      return [{ key: 'page', label: 'Pages', rows: pages }]
    }
    const found: Group[] = searchEverything(entries, typed).map((group) => ({
      key: group.kind,
      label: group.label,
      rows: group.items,
    }))
    if (operations.length > 0) {
      found.push({ key: 'operation', label: 'Opérations', rows: operations })
    }
    return found
  }, [entries, operations, typed])
  const first = groups.flatMap((group) => group.rows).at(0)

  // The field is laid over the list, never before it: on an iPhone a half
  // panel gives its scroll view the panel's whole frame, so rows would be
  // drawn over anything laid out above. The list starts under the field.
  return (
    <>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollIndicatorInsets={{ top: HEAD }}
        contentContainerStyle={{
          paddingTop: HEAD,
          paddingHorizontal: 12,
          paddingBottom: insets.bottom + 16,
        }}
      >
        {!first && (
          <T
            size={16.5}
            color={theme.muted}
            style={{ textAlign: 'center', paddingVertical: 40 }}
          >
            Rien trouvé
          </T>
        )}
        {groups.map((group) =>
          group.rows.length === 0 ? null : (
            <View key={group.key}>
              <T
                size={14.5}
                weight={600}
                color={theme.muted}
                accessibilityRole="header"
                style={{
                  paddingHorizontal: 12,
                  paddingTop: 14,
                  paddingBottom: 4,
                }}
              >
                {group.label}
              </T>
              {group.rows.map((row) => (
                <ResultRow key={row.id} row={row} />
              ))}
            </View>
          ),
        )}
      </ScrollView>
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: HEAD,
          paddingTop: HEAD_TOP,
          paddingHorizontal: 12,
          backgroundColor: theme.panel,
        }}
      >
        <View
          style={{
            height: FIELD,
            borderRadius: 18,
            paddingHorizontal: 16,
            gap: 12,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: theme.card,
          }}
        >
          <Search size={20} color={theme.muted} />
          <TextInput
            autoFocus
            accessibilityLabel="Rechercher dans Capi"
            placeholder="Rechercher"
            placeholderTextColor={theme.muted}
            value={typed}
            onChangeText={setTyped}
            onSubmitEditing={() => first && open(first)}
            maxLength={200}
            maxFontSizeMultiplier={LARGEST_TEXT}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="go"
            clearButtonMode="while-editing"
            style={{
              flex: 1,
              minWidth: 0,
              height: FIELD,
              fontSize: 18,
              fontFamily: face(400),
              color: theme.foreground,
            }}
          />
        </View>
      </View>
    </>
  )
}

/** A result: its disc, its name, a few words or a figure at the end. */
function ResultRow({ row }: { row: Row }) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityRole="button"
      accessibilityLabel={row.detail ? `${row.name}, ${row.detail}` : row.name}
      onPress={() => open(row)}
      style={{
        minHeight: ROW,
        paddingHorizontal: 12,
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
