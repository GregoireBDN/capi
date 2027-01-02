import { BY_HAND } from '@capi/shared/titles'
import { ChevronRight, Pencil, Search, X } from 'lucide-react-native'
import { memo, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { TextInput } from '#/ui/covered'
import { useNearEnd } from '#/ui/long-page'
import { Press } from '#/ui/Press'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { useInk } from './ink'
import { KeyPair, PinnedFoot, Rise } from './layout'
import { Key, Title } from './parts'

/** One share, fund or coin of the list. */
export interface Holding {
  id: string
  /** Its logo, 44 wide. */
  badge: ReactNode
  name: string
  /** Under its name: « AIR · Action », « 5 × 612,40 € ». */
  detail?: string
  /** What they are worth, at the end of the row. */
  amount?: string
}

export interface HoldingsSearch {
  /** « Nom, code ou ISIN » */
  placeholder: string
  typed: string
  onType: (typed: string) => void
  /** What is typed finds, or what is offered while nothing is. */
  found: readonly Holding[]
  /** Asks for the rest; absent at the end, and while it is on its way. */
  onMore?: () => void
  /** The answer to what is typed is on its way. */
  waiting: boolean
  failed: boolean
  onPick: (id: string) => void
}

interface HoldingsListProps {
  /** « Tes titres »; a panel names itself. */
  title?: string
  note?: string
  /** In the title's place once something is there. */
  total?: { label: string; value: string } | null
  held: readonly Holding[]
  /** One already there, to correct it. */
  onOpen?: (id: string) => void
  search: HoldingsSearch
  /** One the search does not know: « Ajouter à la main », always in sight. */
  onByHand?: () => void
  /** Left out in a panel, whose way back is at its top. */
  onBack?: () => void
  /** « Continuer », once something is there; left out with nothing after. */
  onDone?: () => void
  /** « Continuer » is at work. */
  busy?: boolean
}

/**
 * What is held, one after the other (#1955, the owner's « Un par un »,
 * 2027-01-01): the total, the search, and the ones already there, each
 * touched to correct it, then what can be added, on and on. While one
 * types, what the search finds takes the place of both. Knows nothing of
 * shares or coins, nor of the screen or the panel it is in.
 */
export function HoldingsList({
  title,
  note,
  total,
  held,
  onOpen,
  search,
  onByHand,
  onBack,
  onDone,
  busy = false,
}: HoldingsListProps) {
  const searching = search.typed.trim() !== ''
  return (
    <>
      {(total || title) && (
        <Rise at={0}>
          {total ? <Total {...total} /> : <Title title={title!} note={note} />}
        </Rise>
      )}
      <Rise at={1}>
        <View style={{ gap: 12 }}>
          <SearchBox search={search} />
          {!searching && held.length > 0 && (
            <Card style={{ padding: 6 }}>
              {held.map((one) => (
                <HoldingLine
                  key={one.id}
                  one={one}
                  onSelect={(id) => onOpen?.(id)}
                />
              ))}
            </Card>
          )}
          <FoundHoldings
            search={search}
            besides={searching ? undefined : held}
          />
        </View>
      </Rise>
      {onDone && (
        <PinnedFoot>
          <View style={{ gap: 8 }}>
            {onByHand && (
              <Key
                second
                icon={Pencil}
                label={BY_HAND}
                disabled={busy}
                onPress={onByHand}
              />
            )}
            <KeyPair
              back={
                onBack && (
                  <Key quiet label="Retour" disabled={busy} onPress={onBack} />
                )
              }
              on={
                <Key
                  label="Continuer"
                  busy={busy}
                  disabled={held.length === 0}
                  onPress={onDone}
                />
              }
            />
          </View>
        </PinnedFoot>
      )}
    </>
  )
}

/** « Ton PEA » and what it adds up to, straight on the screen. */
export function Total({ label, value }: { label: string; value: string }) {
  const ink = useInk()
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`}>
      <T size={19} color={ink.soft}>
        {label}
      </T>
      <T
        size={56}
        weight="figure"
        color={ink.text}
        tabular
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1}
      >
        {value}
      </T>
    </View>
  )
}

/** The field, white on any page, with a ✕ once something is typed. */
export function SearchBox({
  search,
}: {
  search: Pick<HoldingsSearch, 'placeholder' | 'typed' | 'onType'>
}) {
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
      <Search size={20} color={theme.primary} style={{ flexShrink: 0 }} />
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
          minWidth: 0,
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

/** What the search finds, on and on. */
export function FoundHoldings({
  search,
  besides = [],
}: {
  search: HoldingsSearch
  /** On the page already: not offered again. */
  besides?: readonly Holding[]
}) {
  const ink = useInk()
  const { waiting, failed } = search
  const there = new Set(besides.map(({ id }) => id))
  const found = search.found.filter(({ id }) => !there.has(id))
  useNearEnd(search.onMore, found.length)
  const pick = useRef(search.onPick)
  useEffect(() => {
    pick.current = search.onPick
  })
  // The same one each time: a row is drawn once, however long the list.
  const onSelect = useRef((id: string) => pick.current(id))
  const said = failed
    ? 'Recherche impossible, réessaie'
    : search.found.length === 0 && !waiting
      ? 'Rien à ce nom'
      : null
  return (
    <View style={{ gap: 10 }}>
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
            <HoldingLine key={one.id} one={one} onSelect={onSelect.current} />
          ))}
        </Card>
      )}
    </View>
  )
}

/** One row: what it is worth at its end, or that it opens. */
const HoldingLine = memo(function HoldingLine({
  one,
  onSelect,
}: {
  one: Holding
  onSelect: (id: string) => void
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
        minHeight: 64,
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
      {one.amount ? (
        <T weight={600} tabular>
          {one.amount}
        </T>
      ) : (
        <ChevronRight size={18} color={theme.muted} />
      )}
    </Press>
  )
})
