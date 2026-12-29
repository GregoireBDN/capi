import type { PanelFact } from '@capi/shared/panel-facts'
import { ChevronLeft, TrendingDown, TrendingUp } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { RoundKey } from '#/ui/RoundKey'
import { T, TIGHT_TEXT } from '#/ui/T'

/** What a panel is about: an icon, or a line's ticker, on its own colour. */
export interface MoneyBadge {
  icon?: LucideIcon
  letters?: string
  color: string
}

const BADGE = 80
/** The panel shows between the badge and the card, as a ring. */
const RING = 7
/** How far the badge stands out of the card. */
const OUT = 38
const FACT = 48

/**
 * The one card of a money panel (#1631, the owner's « La pastille »), the
 * web's `MoneyCard`: what it is about as a big round badge on the card's top
 * edge, its name, the gesture in two or three words when the key does not say
 * it, the amount as the big figure, then what is known, a line each. What can
 * be chosen is under it, a `ChoiceField` each.
 */
export function MoneyCard({
  badge,
  name,
  gesture,
  facts = [],
  error,
  onBack,
  rows,
  children,
}: {
  badge: MoneyBadge
  name: string
  gesture?: string
  facts?: readonly PanelFact[]
  /** Takes the last fact's place: the card keeps its height. */
  error?: string
  /** Opened from a list: ‹ in the corner turns back to it. */
  onBack?: () => void
  /** Under the facts: the parts of the amount, each one a tap away. */
  rows?: ReactNode
  /** The figure (`MoneyFigure`), and its key (`WithShortcut`). */
  children: ReactNode
}) {
  const theme = useTheme()
  const { icon: Icon, letters, color } = badge
  return (
    <Card
      style={{
        marginTop: OUT + 2,
        paddingTop: BADGE - OUT + 10,
        paddingHorizontal: 12,
        paddingBottom: 10,
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: 'absolute',
          top: -OUT - RING,
          left: 0,
          right: 0,
          alignItems: 'center',
        }}
      >
        <View
          style={{
            width: BADGE + 2 * RING,
            height: BADGE + 2 * RING,
            borderRadius: BADGE / 2 + RING,
            borderWidth: RING,
            borderColor: theme.panel,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: color,
          }}
        >
          {Icon ? (
            <Icon size={34} color="#ffffff" strokeWidth={1.9} />
          ) : (
            <T size={20} weight={600} color="#ffffff" allowFontScaling={false}>
              {letters}
            </T>
          )}
        </View>
      </View>
      {onBack && (
        <View style={{ position: 'absolute', top: 12, left: 12, zIndex: 1 }}>
          <RoundKey
            kind="band"
            label="Retour"
            icon={ChevronLeft}
            onPress={() => {
              haptic.key()
              onBack()
            }}
          />
        </View>
      )}
      <T
        size={20}
        weight={600}
        accessibilityRole="header"
        maxFontSizeMultiplier={TIGHT_TEXT}
        numberOfLines={2}
        style={{ textAlign: 'center', paddingHorizontal: 44 }}
      >
        {name}
      </T>
      {gesture && (
        <T
          size={15.5}
          weight={500}
          color={theme.muted}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ textAlign: 'center' }}
        >
          {gesture}
        </T>
      )}
      {children}
      {(error ? facts.slice(0, -1) : facts).map((fact) => (
        <Fact key={fact.label} {...fact} />
      ))}
      {error && (
        <View style={{ minHeight: FACT, justifyContent: 'center' }}>
          <T
            size={16}
            weight={500}
            color={theme.destructive}
            accessibilityRole="alert"
            style={{ textAlign: 'center' }}
          >
            {error}
          </T>
        </View>
      )}
      {rows}
    </Card>
  )
}

function Fact({ label, value, tone, strong = false, wrong }: PanelFact) {
  const theme = useTheme()
  const first = strong || wrong
  const ink = wrong ? theme.destructive : undefined
  return (
    <View
      accessible
      accessibilityRole={wrong ? 'alert' : undefined}
      style={{
        minHeight: FACT,
        paddingHorizontal: 6,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T
        size={17.5}
        weight={first ? 600 : undefined}
        color={first ? ink : theme.muted}
        style={{ flex: 1 }}
      >
        {label}
      </T>
      {tone ? (
        <TonePill tone={tone}>{value}</TonePill>
      ) : (
        <T size={first ? 20 : 17.5} weight={600} color={ink} tabular>
          {value}
        </T>
      )}
    </View>
  )
}

/** « ↗ 750 € »: gained in green, lost in grey, never red. */
function TonePill({
  tone,
  children,
}: {
  tone: 'good' | 'bad'
  children: string
}) {
  const theme = useTheme()
  const good = tone === 'good'
  const Icon = good ? TrendingUp : TrendingDown
  const ink = good ? theme.good : theme.bad
  return (
    <View
      style={{
        borderRadius: 99,
        paddingVertical: 5,
        paddingLeft: 10,
        paddingRight: 12,
        gap: 6,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: good ? mix(theme.done, theme.card, 0.18) : theme.track,
      }}
    >
      <Icon size={18} color={ink} />
      <T size={17.5} weight={600} color={ink} tabular>
        {children}
      </T>
    </View>
  )
}
