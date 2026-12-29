import { ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { plural } from '@capi/shared/plural'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { CountBadge } from '#/ui/CountBadge'
import { Press } from '#/ui/Press'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T, TIGHT_TEXT } from '#/ui/T'

/** Between the last key and the list reading again. */
const WAIT_MS = 300
const HEIGHT = 48
const MOST = 99

/**
 * The search with « Filtres » inside it, and « À revoir » at its end (#406):
 * amber, the colour of the rows to review, never one of the filters.
 */
export function SearchBar({
  q,
  filters,
  reviewing,
  reviewCount,
  onSearch,
  onFilters,
  onReview,
}: {
  q: string
  /** How many filters are set. */
  filters: number
  reviewing: boolean
  /** What waits over every date; null while not known. */
  reviewCount: number | null
  onSearch: (q: string | undefined) => void
  onFilters: () => void
  onReview: (on: boolean) => void
}) {
  const theme = useTheme()
  const [text, setText] = useState(q)
  const sent = useRef(q)
  // Follows the search when it changes from elsewhere (« Réinitialiser »).
  useEffect(() => {
    if (q === sent.current) return
    sent.current = q
    setText(q)
  }, [q])
  useEffect(() => {
    const next = text.trim()
    if (next === sent.current) return
    const timer = setTimeout(() => {
      sent.current = next
      onSearch(next || undefined)
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [text, onSearch])
  // None at all: nothing to offer, unless it is on (#393).
  const offered = reviewing || reviewCount === null || reviewCount > 0
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View
        style={{
          flex: 1,
          height: HEIGHT,
          borderRadius: HEIGHT / 2,
          paddingLeft: 16,
          paddingRight: 2,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
          // White as a card: the pale fill was lost on the grey page.
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        }}
      >
        <Search size={20} color={theme.muted} />
        <TextInput
          accessibilityLabel="Rechercher une opération"
          placeholder="Rechercher"
          placeholderTextColor={theme.muted}
          value={text}
          onChangeText={setText}
          maxLength={200}
          maxFontSizeMultiplier={LARGEST_TEXT}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
          style={{
            flex: 1,
            minWidth: 0,
            height: HEIGHT,
            fontSize: 18,
            fontFamily: face(400),
            color: theme.foreground,
          }}
        />
        <Press
          sink={0.9}
          accessibilityLabel={
            filters > 0 ? `Filtres, ${filters} actifs` : 'Filtres'
          }
          onPress={() => {
            haptic.open()
            onFilters()
          }}
          style={{
            width: 44,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SlidersHorizontal
            size={20}
            color={filters > 0 ? theme.primary : theme.foreground}
          />
          <CountBadge
            value={filters}
            style={{ position: 'absolute', top: 2, right: 0 }}
          />
        </Press>
      </View>
      {offered && (
        <ReviewKey
          on={reviewing}
          count={reviewCount}
          onPress={() => {
            haptic.choice()
            onReview(!reviewing)
          }}
        />
      )}
    </View>
  )
}

/** Off: how many wait, and ›. On: solid, with × to leave. */
function ReviewKey({
  on,
  count,
  onPress,
}: {
  on: boolean
  count: number | null
  onPress: () => void
}) {
  const theme = useTheme()
  const counted = !on && count !== null && count > 0
  const ink = on ? theme.onWarning : theme.foreground
  const Mark = on ? X : ChevronRight
  return (
    <Press
      sink={0.94}
      accessibilityLabel={
        counted ? `${plural(count, 'opération')} à revoir` : 'À revoir'
      }
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{
        height: HEIGHT,
        borderRadius: HEIGHT / 2,
        paddingLeft: counted ? 8 : 16,
        paddingRight: 10,
        gap: 6,
        flexDirection: 'row',
        alignItems: 'center',
        // Off, a white key as on the web: a pale amber was lost on the page.
        backgroundColor: on ? theme.warning : theme.card,
        boxShadow: theme.shadow,
      }}
    >
      {counted ? (
        <View
          style={{
            height: 32,
            minWidth: 32,
            borderRadius: 16,
            paddingHorizontal: 7,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.warning,
          }}
        >
          <T
            size={16}
            weight={700}
            tabular
            color={theme.onWarning}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {count > MOST ? `${MOST}+` : count}
          </T>
        </View>
      ) : (
        <T
          size={17}
          weight={600}
          color={ink}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          À revoir
        </T>
      )}
      <Mark size={18} color={ink} />
    </Press>
  )
}
