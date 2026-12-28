import { guideInk, isRinged } from '@capi/shared/bank-guides'
import type {
  BankGuide,
  GuidePiece,
  GuideRing,
  GuideStep,
} from '@capi/shared/bank-guides'
import { FileUp, PencilLine, Search } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { DimensionValue, ViewStyle } from 'react-native'
import { mix, pale, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { T } from '#/ui/T'

/*
 * A bank's screen, drawn (#1594), as on the web: its colour and its menu
 * words, grey lines for what the guide leaves out, one place ringed. Never
 * a copy: no logo, no image, « Dessin » on each one. Every screen is as
 * tall as the others, whatever the phone's text size.
 */

const HEIGHT = 228
const BAR = 38
/** The ring's line, and the gap of paper between it and what it rings. */
const LINE = 2.5
const GAP = 3

const WIDTH: Record<'short' | 'medium' | 'long', DimensionValue> = {
  short: '33%',
  medium: '60%',
  long: '92%',
}

/** The colours of a drawing: the phone's theme, then the bank's two. */
interface Inks {
  theme: Theme
  paper: string
  grey: string
  soft: string
  accent: string
  onAccent: string
}

function Word({
  children,
  color,
  size = 12,
  weight = 500,
}: {
  children: string
  color: string
  size?: number
  weight?: 400 | 500 | 600 | 700
}) {
  return (
    <T
      size={size}
      weight={weight}
      color={color}
      numberOfLines={1}
      allowFontScaling={false}
    >
      {children}
    </T>
  )
}

/**
 * Capi's blue ring around the place to press, with a rim of paper so it
 * reads on any colour. It takes no room: the pieces stay where they are.
 */
function Ringed({
  on,
  radius,
  paper,
  self = false,
  children,
}: {
  on: boolean
  radius: number
  paper: string
  /** As wide as what it holds, not as its line. */
  self?: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const around: ViewStyle = self ? { alignSelf: 'flex-start' } : {}
  if (!on) return <View style={around}>{children}</View>
  return (
    <View
      style={[
        around,
        {
          zIndex: 1,
          margin: -(LINE + GAP),
          padding: GAP,
          borderWidth: LINE,
          borderColor: theme.primary,
          borderRadius: radius + LINE + GAP,
          backgroundColor: paper,
        },
      ]}
    >
      {children}
    </View>
  )
}

function Grey({ inks, style }: { inks: Inks; style?: ViewStyle }) {
  return (
    <View
      style={[
        { height: 8, borderRadius: 4, backgroundColor: inks.grey },
        style,
      ]}
    />
  )
}

function Piece({
  piece,
  at,
  ring,
  inks,
}: {
  piece: GuidePiece
  /** Its place on the screen, from the top. */
  at: number
  ring: GuideRing
  inks: Inks
}) {
  const { theme, paper } = inks
  const whole = isRinged(ring, at)
  if (piece.kind === 'line')
    return <Grey inks={inks} style={{ width: WIDTH[piece.width] }} />
  if (piece.kind === 'row')
    return (
      <Ringed on={whole} radius={9} paper={paper}>
        <View
          style={{
            height: 34,
            borderRadius: 9,
            paddingHorizontal: 10,
            gap: 8,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: inks.soft,
          }}
        >
          {piece.label && (
            <Word color={theme.foreground} weight={600}>
              {piece.label}
            </Word>
          )}
          <Grey inks={inks} style={{ flex: 1 }} />
          <Grey inks={inks} style={{ width: 34 }} />
        </View>
      </Ringed>
    )
  if (piece.kind === 'button')
    return (
      <Ringed on={whole} radius={16} paper={paper} self>
        <View
          style={{
            height: 32,
            borderRadius: 16,
            paddingHorizontal: 14,
            justifyContent: 'center',
            backgroundColor: piece.filled ? inks.accent : 'transparent',
            borderWidth: piece.filled ? 0 : 1.5,
            borderColor: mix(theme.foreground, paper, 0.25),
          }}
        >
          <Word
            color={piece.filled ? inks.onAccent : theme.foreground}
            weight={600}
          >
            {piece.label}
          </Word>
        </View>
      </Ringed>
    )
  if (piece.kind === 'search')
    return (
      <View style={{ alignSelf: 'flex-end' }}>
        <Ringed on={whole} radius={17} paper={paper} self>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: mix(theme.foreground, paper, 0.08),
            }}
          >
            <Search size={16} color={theme.foreground} />
          </View>
        </Ringed>
      </View>
    )
  if (piece.kind === 'dates')
    return (
      <Ringed on={whole} radius={9} paper={paper} self>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {['01/12', '28/12'].map((day) => (
            <View
              key={day}
              style={{
                width: 72,
                height: 30,
                borderRadius: 8,
                paddingHorizontal: 9,
                justifyContent: 'center',
                borderWidth: 1.5,
                borderColor: mix(theme.foreground, paper, 0.2),
              }}
            >
              <Word color={theme.muted} weight={400}>
                {day}
              </Word>
            </View>
          ))}
        </View>
      </Ringed>
    )
  if (piece.kind === 'menu')
    return (
      <View
        style={{
          width: 190,
          maxWidth: '100%',
          padding: 5,
          gap: 2,
          borderRadius: 10,
          backgroundColor: inks.soft,
        }}
      >
        {piece.items.map((item, entry) => (
          <Ringed
            key={item}
            on={isRinged(ring, at, entry)}
            radius={7}
            paper={paper}
          >
            <View
              style={{
                height: 28,
                borderRadius: 7,
                paddingHorizontal: 9,
                justifyContent: 'center',
              }}
            >
              <Word color={theme.foreground}>{item}</Word>
            </View>
          </Ringed>
        ))}
      </View>
    )
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {piece.items.map((item, entry) => (
        <Ringed
          key={item}
          on={isRinged(ring, at, entry)}
          radius={14}
          paper={paper}
        >
          <View
            style={{
              height: 28,
              borderRadius: 14,
              paddingHorizontal: 12,
              justifyContent: 'center',
              backgroundColor: entry === 0 ? inks.accent : inks.soft,
            }}
          >
            <Word
              color={entry === 0 ? inks.onAccent : theme.foreground}
              weight={600}
            >
              {item}
            </Word>
          </View>
        </Ringed>
      ))}
    </View>
  )
}

function Screen({
  label,
  paper,
  children,
}: {
  label: string
  paper: string
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ borderRadius: 16, boxShadow: theme.shadow }}
    >
      <View
        style={{
          height: HEIGHT,
          borderRadius: 16,
          overflow: 'hidden',
          backgroundColor: paper,
        }}
      >
        {children}
      </View>
    </View>
  )
}

/** The words of the bank's menu, one of them ringed when it is pressed. */
function MenuWords({
  step,
  color,
  under,
  paper,
}: {
  step: GuideStep
  color: string
  /** As tabs: the first one underlined in this colour. */
  under?: string
  paper: string
}) {
  return step.nav.map((word, at) => {
    const pressed = step.ring.at === 'nav' && step.ring.index === at
    return (
      <Ringed key={word} on={pressed} radius={6} paper={paper}>
        <View
          style={{
            paddingHorizontal: 5,
            paddingVertical: 3,
            borderBottomWidth: under && at === 0 && !pressed ? 2 : 0,
            borderBottomColor: under,
          }}
        >
          <Word color={color}>{word}</Word>
        </View>
      </Ringed>
    )
  })
}

/** One step of a bank's guide, drawn in the bank's colours. */
export function BankScreen({
  guide,
  step,
  app = false,
}: {
  guide: BankGuide
  step: GuideStep
  /** The bank's app: its bar carries no menu words. */
  app?: boolean
}) {
  const theme = useTheme()
  const paper = theme.card
  const inks: Inks = {
    theme,
    paper,
    grey: mix(theme.foreground, paper, 0.1),
    soft: mix(theme.foreground, paper, 0.05),
    accent: guide.accent,
    onAccent: guideInk(guide.accent),
  }
  const onBar = guideInk(guide.color)
  const tabs = guide.menu === 'tabs' && !app
  return (
    <Screen
      paper={paper}
      label={`Dessin d’un écran ${app ? 'de l’appli' : 'du site'} ${guide.name} : ${step.say} ${step.quote ?? ''}`}
    >
      <View
        style={{
          height: BAR,
          paddingHorizontal: 12,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: guide.color,
        }}
      >
        <Word color={onBar} size={13} weight={700}>
          {guide.name}
        </Word>
        {/* On a narrow phone the words give way, never the mark. */}
        <View
          style={{
            flex: 1,
            gap: 10,
            height: BAR,
            paddingLeft: 6,
            marginLeft: -6,
            overflow: 'hidden',
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          {!tabs && <MenuWords step={step} color={onBar} paper={guide.color} />}
        </View>
        {/* The mark, in the bar's two inks swapped: it reads on any colour. */}
        <View
          style={{
            height: 22,
            borderRadius: 11,
            paddingHorizontal: 9,
            gap: 5,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: onBar,
          }}
        >
          <PencilLine size={11} color={guide.color} />
          <Word color={guide.color} size={11} weight={600}>
            Dessin
          </Word>
        </View>
      </View>
      {tabs && (
        <View
          style={{
            height: 32,
            paddingHorizontal: 10,
            gap: 8,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: inks.soft,
          }}
        >
          <MenuWords
            step={step}
            color={theme.foreground}
            under={guide.accent}
            paper={paper}
          />
        </View>
      )}
      <View
        style={{
          flex: 1,
          gap: 10,
          paddingHorizontal: 14,
          paddingVertical: 12,
          justifyContent: 'center',
        }}
      >
        {step.body.map((piece, at) => (
          <Piece key={at} piece={piece} at={at} ring={step.ring} inks={inks} />
        ))}
      </View>
    </Screen>
  )
}

/** The last screen is Capi's own: the file goes back where it is read. */
export function CapiScreen() {
  const theme = useTheme()
  return (
    <Screen paper={theme.card} label="Capi : déposer le relevé">
      <View
        style={{
          height: BAR,
          paddingHorizontal: 12,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.primary,
        }}
      >
        <Word color={theme.onPrimary} size={13} weight={700}>
          Capi
        </Word>
        <Word color={theme.onPrimary}>Relevés</Word>
      </View>
      <View
        style={{
          flex: 1,
          gap: 8,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pale(theme.primary, theme.card, theme),
          }}
        >
          <FileUp size={22} color={theme.primary} />
        </View>
        <Word color={theme.foreground} size={13} weight={600}>
          Déposer un relevé
        </Word>
        <Word color={theme.muted} weight={400}>
          export.csv
        </Word>
      </View>
    </Screen>
  )
}
