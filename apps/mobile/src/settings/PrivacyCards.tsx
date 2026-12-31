import { privacyCards } from '@capi/shared/privacy'
import type { PrivacyCard } from '@capi/shared/privacy'
import { PRIVACY_ART } from '@capi/shared/privacy-art'
import { useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'
import { PrivacyArtwork } from './PrivacyArt'

/** The page's own edge (`Screen`): the row goes to the screen's. */
const EDGE = 20
const GAP = 12
/** What the next card shows of itself. */
const PEEK = 26
const WIDEST = 326
const HEIGHT = 460

function Card({
  card,
  width,
  seen,
}: {
  card: PrivacyCard
  width: number
  seen: boolean
}) {
  const size = Math.min(43, width * 0.132)
  return (
    <View
      accessible
      accessibilityLabel={`${card.title.replaceAll('\n', ' ')}. ${card.line}`}
      style={{
        width,
        height: HEIGHT,
        borderRadius: 32,
        borderCurve: 'continuous',
        overflow: 'hidden',
        justifyContent: 'flex-end',
        gap: 12,
        paddingHorizontal: 24,
        paddingBottom: 26,
        backgroundColor: PRIVACY_ART[card.id].ground,
      }}
    >
      <PrivacyArtwork id={card.id} size={width} seen={seen} />
      <T
        size={size}
        weight={700}
        color="#ffffff"
        maxFontSizeMultiplier={1}
        style={{ lineHeight: size * 1.02, letterSpacing: size * -0.04 }}
      >
        {card.title}
      </T>
      <T
        size={17.5}
        color="#ffffff"
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ lineHeight: 22.5 }}
      >
        {card.line}
      </T>
    </View>
  )
}

/**
 * « Grandes cartes à faire défiler » (#1855), the web's own: one idea a
 * card, in full colour, the next one showing at the edge. No card for the
 * assistants while « Assistant IA » is off (#1053).
 */
export function PrivacyCards() {
  const theme = useTheme()
  const cards = privacyCards(useModules()('assistant'))
  const width = Math.min(WIDEST, useWindowDimensions().width - 2 * EDGE - PEEK)
  const step = width + GAP
  const [at, setAt] = useState(0)
  const [reached, setReached] = useState(0)
  return (
    <View style={{ gap: 16 }}>
      <ScrollView
        horizontal
        accessibilityLabel="Qui voit ton argent"
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={step}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => {
          const last = cards.length - 1
          const { contentOffset, contentSize, layoutMeasurement } = nativeEvent
          const most = contentSize.width - layoutMeasurement.width
          // By share of the way: the last card may not reach the edge.
          const share = most > 0 ? contentOffset.x / most : 0
          const now = Math.max(0, Math.min(last, Math.round(share * last)))
          setAt(now)
          setReached((before) => Math.max(before, now))
        }}
        style={{ marginHorizontal: -EDGE }}
        contentContainerStyle={{ gap: GAP, paddingHorizontal: EDGE }}
      >
        {cards.map((card, index) => (
          <Card
            key={card.id}
            card={card}
            width={width}
            seen={index <= reached}
          />
        ))}
      </ScrollView>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ flexDirection: 'row', justifyContent: 'center', gap: 7 }}
      >
        {cards.map((card, index) => (
          <View
            key={card.id}
            style={{
              width: index === at ? 26 : 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: theme.primary,
              opacity: index === at ? 1 : 0.25,
            }}
          />
        ))}
      </View>
    </View>
  )
}
