import { guideInk, isRinged } from '@capi/shared/bank-guides'
import type {
  BankGuide,
  GuidePiece,
  GuideRing,
  GuideStep,
} from '@capi/shared/bank-guides'
import { ChevronDown, FileUp, Search, Share } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { DimensionValue, ViewStyle } from 'react-native'
import { mix, pale, useTheme } from '#/lib/theme'
import { ChoiceMark, PhoneFrame, TitleBand, Word } from './drawing-parts'
import type { Inks } from './drawing-parts'

/*
 * A bank's screen, drawn (#1594), as on the web: its colour and its menu
 * words, grey lines for what the guide leaves out, one place ringed. Never
 * a copy: no logo, no image. Every screen is as tall
 * as the others, whatever the phone's text size.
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

/** The share icon at the right of an app's top bar. */
function ShareKey({
  guide,
  step,
  inks,
}: {
  guide: BankGuide
  step: GuideStep
  inks: Inks
}) {
  const bar = guide.appColor ?? guide.color
  return (
    <Ringed on={step.ring.at === 'share'} radius={12} paper={inks.paper}>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: bar,
        }}
      >
        <Share size={15} color={guideInk(bar)} />
      </View>
    </Ringed>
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
          {!inks.narrow && <Grey inks={inks} style={{ width: 34 }} />}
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
  if (piece.kind === 'tabs')
    return (
      <View
        style={{
          height: 40,
          marginTop: 'auto',
          marginBottom: -10,
          marginHorizontal: -12,
          paddingHorizontal: 8,
          borderTopWidth: 1,
          borderTopColor: inks.grey,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {piece.items.map((item, entry) => (
          <Ringed
            key={item}
            on={isRinged(ring, at, entry)}
            radius={6}
            paper={paper}
          >
            <View style={{ padding: 4 }}>
              <Word size={10} color={theme.foreground}>
                {item}
              </Word>
            </View>
          </Ringed>
        ))}
      </View>
    )
  if (piece.kind === 'choices')
    return (
      <View style={{ gap: 4, alignItems: 'flex-start' }}>
        {piece.items.map((item, entry) => (
          <Ringed
            key={item}
            on={isRinged(ring, at, entry)}
            radius={7}
            paper={paper}
            self
          >
            <View
              style={{
                gap: 8,
                height: 24,
                paddingLeft: 4,
                paddingRight: 10,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <ChoiceMark
                as={piece.as}
                on={entry === piece.chosen}
                inks={inks}
              />
              <Word color={theme.foreground}>{item}</Word>
            </View>
          </Ringed>
        ))}
      </View>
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
  opened,
  light,
  paper,
}: {
  step: GuideStep
  color: string
  /** The open part's word, and the line under it. */
  opened: string
  /** On a white bar: each word opens a menu. */
  light: boolean
  paper: string
}) {
  return step.nav.map((word, at) => {
    const pressed = step.ring.at === 'nav' && step.ring.index === at
    const ink = step.open === at ? opened : color
    return (
      <Ringed key={word} on={pressed} radius={6} paper={paper}>
        <View
          style={{
            paddingHorizontal: 5,
            paddingVertical: 3,
            gap: 3,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Word color={ink}>{word}</Word>
          {light && <ChevronDown size={10} color={ink} />}
          {step.open === at && (
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: -8,
                height: 2,
                backgroundColor: opened,
              }}
            />
          )}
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
    narrow: app,
  }
  const light = guide.menu === 'light'
  const bar = light ? '#ffffff' : guide.color
  const onBar = guideInk(bar)
  const label = `Dessin d’un écran ${app ? 'de l’appli' : 'du site'} ${guide.name} : ${step.say} ${step.quote ?? ''}`
  if (app)
    return (
      <Screen paper={paper} label={label}>
        <PhoneFrame
          guide={guide}
          title={step.title}
          action={
            step.share && <ShareKey guide={guide} step={step} inks={inks} />
          }
          inks={inks}
        >
          {step.body.map((piece, at) => (
            <Piece
              key={at}
              piece={piece}
              at={at}
              ring={step.ring}
              inks={inks}
            />
          ))}
        </PhoneFrame>
      </Screen>
    )
  return (
    <Screen paper={paper} label={label}>
      <View
        style={{
          height: BAR,
          paddingHorizontal: 12,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: bar,
          zIndex: 1,
          boxShadow: light ? '0 1px 5px rgba(0, 0, 0, 0.14)' : undefined,
        }}
      >
        <Word color={light ? guide.color : onBar} size={13} weight={700}>
          {guide.name}
        </Word>
        {/* A word that does not fit goes whole (the next line is hidden). */}
        <View
          style={{
            flex: 1,
            columnGap: 10,
            rowGap: 20,
            height: BAR,
            paddingLeft: 6,
            paddingVertical: 8,
            marginLeft: -6,
            overflow: 'hidden',
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignContent: 'flex-start',
            alignItems: 'center',
          }}
        >
          <MenuWords
            step={step}
            color={onBar}
            // On a coloured bar the bank's second colour may not read.
            opened={light ? guide.accent : onBar}
            light={light}
            paper={bar}
          />
        </View>
      </View>
      {step.title && <TitleBand guide={guide}>{step.title}</TitleBand>}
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
export function CapiScreen({ pdf = false }: { pdf?: boolean }) {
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
          {pdf ? 'extrait.pdf' : 'export.csv'}
        </Word>
      </View>
    </Screen>
  )
}
