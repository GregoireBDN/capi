import { OVERDRAWN } from '@capi/shared/account-values'
import type { PanelFact } from '@capi/shared/panel-facts'
import { TrendingDown, TrendingUp } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { PANEL_TOP, PanelBackKey } from '#/ui/PanelTop'
import { T, TIGHT_TEXT } from '#/ui/T'
import { BADGE, BADGE_OUT, CardBadge, WalkBadges } from './MoneyBadge'
import type { MoneyBadge, MoneyWalk } from './MoneyBadge'

const FACT = 48
/** Between ‹ and the card under it. */
const TOP_GAP = 10

/**
 * The one card of a money panel (#1631, the owner's « La pastille »), the
 * web's `MoneyCard`: what it is about as a big round badge on the card's top
 * edge, its name, the gesture in two or three words when the key does not say
 * it, the amount as the big figure, then what is known, a line each. What can
 * be chosen is under it, a `ChoiceField` each.
 */
export function MoneyCard({
  badge,
  walk,
  name,
  gesture,
  overdrawn = false,
  facts = [],
  error,
  onBack,
  onIcon,
  onPage = false,
  ring,
  rows,
  children,
}: {
  badge: MoneyBadge
  /** One amount after the other: every badge, `badge` the current one. */
  walk?: MoneyWalk
  name: string
  gesture?: string
  /** A balance below zero: the card says so in the gesture's place. */
  overdrawn?: boolean
  facts?: readonly PanelFact[]
  /** Takes the last fact's place: the card keeps its height. */
  error?: string
  /** Opened from a list: ‹ over the card turns back to it. */
  onBack?: () => void
  /** Its icon can be changed: the badge has a pencil. */
  onIcon?: () => void
  /** On a page of the app, under other cards: no room kept for ‹. */
  onPage?: boolean
  /** What the card lies on, around its badge; the page without it. */
  ring?: string
  /** Under the facts: the parts of the amount, each one a tap away. */
  rows?: ReactNode
  /** The figure (`MoneyFigure`), and its key (`WithShortcut`). */
  children?: ReactNode
}) {
  const theme = useTheme()
  const card = (
    <Card
      style={{
        paddingTop: BADGE - BADGE_OUT + 10,
        paddingHorizontal: 12,
        paddingBottom: 10,
      }}
    >
      {walk ? (
        <WalkBadges {...walk} />
      ) : (
        <CardBadge badge={badge} ring={ring} onIcon={onIcon} />
      )}
      <T
        size={20}
        weight={600}
        accessibilityRole="header"
        maxFontSizeMultiplier={TIGHT_TEXT}
        // From one to the next, the card keeps its height.
        numberOfLines={walk ? 1 : 2}
        style={{ textAlign: 'center', paddingHorizontal: 12 }}
      >
        {name}
      </T>
      {gesture && (
        <T
          size={15.5}
          weight={overdrawn ? 600 : 500}
          color={overdrawn ? undefined : theme.muted}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ textAlign: 'center' }}
        >
          {overdrawn ? OVERDRAWN : gesture}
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
  return (
    // ‹ and the badge share the panel's top row, at `PanelTop`'s height.
    <View style={{ paddingTop: onPage ? BADGE_OUT + 2 : PANEL_TOP + TOP_GAP }}>
      {onBack && <PanelBackKey label="Retour" onPress={onBack} />}
      {card}
    </View>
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
