import { Plus, Search, X } from 'lucide-react-native'
import { useRef } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { TextInput } from '#/ui/covered'
import { Press } from '#/ui/Press'
import { face, LARGEST_TEXT, T } from '#/ui/T'

/** One share, fund or coin of the list. */
export interface Holding {
  id: string
  /** What it is, in a disc of 40. */
  badge: ReactNode
  name: string
  /** How many, under its name: « 5 × 612,40 € ». */
  detail?: string
  /** What they are worth, at the end of the row. */
  amount?: string
}

export interface HoldingsSearch {
  /** « Une action, un ETF… » */
  placeholder: string
  typed: string
  onType: (typed: string) => void
  /** What is typed finds, or the most common ones while nothing is. */
  found: readonly Holding[]
  /** The answer to what is typed is on its way. */
  waiting: boolean
  failed: boolean
  onPick: (id: string) => void
  /** The way out when it is not there: « L’ajouter à la main ». */
  otherwise?: { label: string; onSelect: () => void }
}

/**
 * The search and what is held (#1955, the owner's « Un par un »,
 * 2027-01-01): each one already there is touched to correct it; while
 * nothing is there, or while one types, what the search finds takes their
 * place. Knows nothing of shares or coins. `ink`: what is written straight
 * on the screen, when it is not the pale page.
 */
export function HoldingsPicker({
  held,
  onOpen,
  search,
  ink,
}: {
  held: readonly Holding[]
  onOpen: (id: string) => void
  search: HoldingsSearch
  ink?: { text: string; soft: string }
}) {
  const theme = useTheme()
  const searching = search.typed.trim() !== '' || held.length === 0
  return (
    <View style={{ gap: 12 }}>
      <SearchBox search={search} />
      {searching ? (
        <Found
          search={search}
          ink={ink ?? { text: theme.foreground, soft: theme.muted }}
        />
      ) : (
        <Card style={{ padding: 6 }}>
          {held.map((one) => (
            <HoldingRow key={one.id} one={one} onSelect={onOpen}>
              {one.amount && (
                <T weight={600} tabular>
                  {one.amount}
                </T>
              )}
            </HoldingRow>
          ))}
        </Card>
      )}
    </View>
  )
}

/** The field, white on any page, with a ✕ once something is typed. */
function SearchBox({ search }: { search: HoldingsSearch }) {
  const theme = useTheme()
  const input = useRef<TextInputInstance>(null)
  return (
    <Card
      style={{
        minHeight: 56,
        borderRadius: 20,
        paddingLeft: 16,
        paddingRight: 6,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <Search size={20} color={theme.primary} />
      <TextInput
        ref={input}
        accessibilityLabel={search.placeholder}
        placeholder={search.placeholder}
        placeholderTextColor={theme.muted}
        value={search.typed}
        onChangeText={search.onType}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        maxFontSizeMultiplier={LARGEST_TEXT}
        style={{
          flex: 1,
          minHeight: 52,
          padding: 0,
          fontFamily: face(500),
          fontSize: 18,
          color: theme.foreground,
        }}
      />
      {search.typed !== '' && (
        <Press
          accessibilityLabel="Effacer la recherche"
          onPress={() => {
            search.onType('')
            input.current?.focus()
          }}
          style={{
            width: 44,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <X size={18} color={theme.muted} />
        </Press>
      )}
    </Card>
  )
}

/** What the search finds, then the way to do without it. */
function Found({
  search,
  ink,
}: {
  search: HoldingsSearch
  ink: { text: string; soft: string }
}) {
  const theme = useTheme()
  const { found, waiting, failed, otherwise } = search
  const typed = search.typed.trim() !== ''
  const said = failed
    ? 'Recherche impossible, réessaie'
    : found.length === 0 && !waiting
      ? 'Rien à ce nom'
      : null
  return (
    <View style={{ gap: 8 }}>
      {!typed && found.length > 0 && (
        <T
          size={16}
          weight={500}
          color={ink.soft}
          accessibilityRole="header"
          style={{ marginLeft: 6 }}
        >
          Les plus courants
        </T>
      )}
      {said && (
        <T
          weight={500}
          color={ink.text}
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center' }}
        >
          {said}
        </T>
      )}
      {found.length > 0 && (
        <Card style={{ padding: 6, opacity: waiting ? 0.7 : 1 }}>
          {found.map((one) => (
            <HoldingRow key={one.id} one={one} onSelect={search.onPick}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pale(theme.primary, theme.card, theme),
                }}
              >
                <Plus size={16} strokeWidth={2.5} color={theme.primary} />
              </View>
            </HoldingRow>
          ))}
        </Card>
      )}
      {otherwise && (
        <Press
          accessibilityLabel={otherwise.label}
          onPress={otherwise.onSelect}
          style={{
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <T weight={600} color={ink.soft}>
            {otherwise.label}
          </T>
        </Press>
      )}
    </View>
  )
}

function HoldingRow({
  one,
  onSelect,
  children,
}: {
  one: Holding
  onSelect: (id: string) => void
  /** At the end of the row. */
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityLabel={[one.name, one.detail, one.amount]
        .filter(Boolean)
        .join(', ')}
      onPress={() => {
        haptic.choice()
        onSelect(one.id)
      }}
      style={{
        minHeight: 54,
        borderRadius: 18,
        paddingVertical: 4,
        paddingHorizontal: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      {one.badge}
      <View style={{ flex: 1 }}>
        <T weight={600} numberOfLines={2}>
          {one.name}
        </T>
        {one.detail && (
          <T size={15} color={theme.muted} tabular>
            {one.detail}
          </T>
        )}
      </View>
      {children}
    </Press>
  )
}
