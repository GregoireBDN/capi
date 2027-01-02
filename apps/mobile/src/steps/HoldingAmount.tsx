import { typedQuantity } from '@capi/shared/holding'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import type { MoneyBadge } from '#/amount/MoneyBadge'
import { MoneyCard } from '#/amount/MoneyCard'
import { mix, pale, useTheme } from '#/lib/theme'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { useInk } from './ink'
import { Foot, KeyPair, Rise } from './layout'
import { Failure, Key } from './parts'

/** Under ten euros the cents are what one reads. */
const SMALL_CENTS = 1000

interface HoldingCardProps {
  /** What is counted: its logo, on the card's top edge. */
  badge: MoneyBadge
  name: string
  /** What it is, under its name: « AIR · Action ». */
  detail?: string
  /** What the big figure is. */
  worthLabel?: string
  /** What they are worth together; null while it is not known. */
  worthCents: number | null
  /** What was won or lost since it was bought. */
  gain?: { cents: number; text: string } | null
  /** In its place, a few plain words: « Tu en auras 26 ». */
  note?: string
  /** « BTC », after the quantity; none for titles. */
  unit?: string
  /** The quantity as typed. */
  value: string
  onChange: (value: string) => void
  /** The keyboard comes up with it; not while correcting one. */
  autoFocus?: boolean
  /** ‹ over the card: back to the page of the panel it comes from. */
  onBack?: () => void
  /** On a screen of its own: no room kept for ‹. */
  onPage?: boolean
  /** The fields after the quantity (`HoldingField`): what one is worth. */
  children?: ReactNode
}

/**
 * How many of a share, a fund or a coin one has (#1955), on the card of
 * every panel (`MoneyCard`; the owner, 2027-01-01: « logo en haut au
 * centre »): its logo in the middle of the top edge, its name, what they
 * are worth as the one big figure, then what is typed, a field a line.
 * Without keys, for a panel that has its own at its foot.
 */
export function HoldingCard({
  detail,
  worthLabel,
  worthCents,
  gain,
  note,
  unit,
  value,
  onChange,
  autoFocus = true,
  children,
  ...card
}: HoldingCardProps) {
  const ink = useInk()
  return (
    <MoneyCard
      {...card}
      gesture={detail}
      ring={ink.page}
      rows={
        <View style={{ marginHorizontal: -6, marginBottom: -4 }}>
          <HoldingField
            label="Quantité"
            value={value}
            onChange={onChange}
            unit={unit}
            strong
            autoFocus={autoFocus}
          />
          {children}
        </View>
      }
    >
      <HoldingWorth
        label={worthLabel}
        cents={worthCents}
        gain={gain}
        note={note}
      />
    </MoneyCard>
  )
}

/** The one big figure of a holding, « Valeur », and what goes under it. */
export function HoldingWorth({
  label = 'Valeur',
  cents,
  gain,
  note,
}: {
  label?: string
  cents: number | null
  gain?: { cents: number; text: string } | null
  note?: string
}) {
  const theme = useTheme()
  const won = gain != null && gain.cents > 0
  const shown =
    cents !== null && cents < SMALL_CENTS
      ? formatCents(cents)
      : formatWholeEuros(cents ?? 0)
  return (
    <View
      style={{ gap: 8, paddingTop: 14, paddingBottom: 8, alignItems: 'center' }}
    >
      <View
        accessible
        accessibilityLabel={`${label}, ${shown}`}
        style={{ opacity: cents === null ? 0.35 : 1 }}
      >
        <T
          size={15.5}
          weight={500}
          color={theme.muted}
          style={{ textAlign: 'center' }}
        >
          {label}
        </T>
        <T
          size={56}
          weight="figure"
          tabular
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
        >
          {shown}
        </T>
      </View>
      {gain && (
        <View
          style={{
            borderRadius: 16,
            paddingHorizontal: 12,
            paddingVertical: 4,
            backgroundColor: won
              ? mix(theme.good, theme.card, 0.16)
              : theme.control,
          }}
        >
          <T
            size={16.5}
            weight={600}
            tabular
            color={won ? theme.good : theme.bad}
          >
            {gain.text}
          </T>
        </View>
      )}
      {note && (
        <T size={17} color={theme.muted} tabular>
          {note}
        </T>
      )}
    </View>
  )
}

/**
 * A whole screen for one `HoldingCard` (#1955, the owner's « Un par un »,
 * 2027-01-01), its keys at its foot.
 */
export function HoldingAmount({
  addLabel = 'Ajouter',
  onAdd,
  onBack,
  onRemove,
  disabled = false,
  busy = false,
  failure = null,
  ...card
}: Omit<HoldingCardProps, 'onBack' | 'onPage'> & {
  addLabel?: string
  onAdd: () => void
  onBack?: () => void
  /** Takes it off the list; left out while it is not on it. */
  onRemove?: () => void
  /** Nothing to add yet. */
  disabled?: boolean
  busy?: boolean
  /** What went wrong, in a few words. */
  failure?: string | null
}) {
  return (
    <>
      <Rise at={0}>
        <HoldingCard {...card} onPage />
      </Rise>
      <Failure>{failure}</Failure>
      <Foot>
        {onRemove && (
          <Key quiet label="Retirer" disabled={busy} onPress={onRemove} />
        )}
        <KeyPair
          back={
            onBack && (
              <Key quiet label="Retour" disabled={busy} onPress={onBack} />
            )
          }
          on={
            <Key
              label={addLabel}
              busy={busy}
              disabled={disabled}
              onPress={onAdd}
            />
          }
        />
      </Foot>
    </>
  )
}

/**
 * One figure typed on a line of the card, its name on the left: the whole
 * line is the field, pale blue while one types in it.
 */
export function HoldingField({
  label,
  value,
  onChange,
  unit,
  strong = false,
  autoFocus = false,
}: {
  label: string
  /** Exact text, as many decimals as it has, never a float. */
  value: string
  onChange: (value: string) => void
  /** « € », « BTC », after what is typed. */
  unit?: string
  /** The one thing asked on the page: larger. */
  strong?: boolean
  autoFocus?: boolean
}) {
  const theme = useTheme()
  const input = useRef<TextInputInstance>(null)
  const [typing, setTyping] = useState(autoFocus)
  return (
    <View
      style={{
        minHeight: 56,
        borderRadius: 18,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: typing
          ? pale(theme.primary, theme.card, theme)
          : 'transparent',
      }}
    >
      <T
        color={typing ? theme.primary : theme.muted}
        onPress={() => input.current?.focus()}
        style={{ flexShrink: 0 }}
      >
        {label}
      </T>
      <TextInput
        ref={input}
        autoFocus={autoFocus}
        accessibilityLabel={label}
        placeholder={strong ? '0' : '0,00'}
        placeholderTextColor={theme.muted}
        keyboardType="decimal-pad"
        selectionColor={theme.primary}
        maxFontSizeMultiplier={LARGEST_TEXT}
        value={value}
        onFocus={() => setTyping(true)}
        onBlur={() => setTyping(false)}
        onChangeText={(text) => {
          const next = typedQuantity(text)
          if (next !== null) onChange(next)
        }}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 52,
          padding: 0,
          textAlign: 'right',
          fontFamily: face(600),
          fontSize: strong ? 24 : 18,
          color: theme.foreground,
        }}
      />
      {unit && (
        <T size={18} weight={600} style={{ marginLeft: -5 }}>
          {unit}
        </T>
      )}
    </View>
  )
}
