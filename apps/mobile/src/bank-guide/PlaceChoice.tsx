import {
  GUIDE_PLACES,
  guideDetour,
  guideInk,
  guidePlaceWord,
} from '@capi/shared/bank-guides'
import type { BankGuide, GuidePlace } from '@capi/shared/bank-guides'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { Word } from './drawing-parts'

/*
 * The devices are drawn in white on the band, whatever the theme: a white
 * bar with the bank's name, a few grey lines, a button in its accent.
 */
const PAPER = '#ffffff'
const INK = '#1d1d1b'
const LINE = {
  height: 5,
  borderRadius: 3,
  backgroundColor: mix(INK, PAPER, 0.12),
} as const
const DEVICE = {
  borderWidth: 4,
  borderColor: INK,
  overflow: 'hidden',
  backgroundColor: PAPER,
} as const

function Lines({ accent }: { accent: string }) {
  return (
    <View style={{ flex: 1, gap: 6, padding: 8 }}>
      <View style={[LINE, { width: '75%' }]} />
      <View style={LINE} />
      <View
        style={{
          width: '50%',
          height: 10,
          marginTop: 1,
          borderRadius: 5,
          backgroundColor: accent,
        }}
      />
    </View>
  )
}

function Computer({ guide }: { guide: BankGuide }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={[DEVICE, { width: 118, height: 78, borderRadius: 8 }]}>
        <View
          style={{ height: 17, paddingHorizontal: 7, justifyContent: 'center' }}
        >
          <Word size={8} weight={700} color={INK}>
            {guide.name}
          </Word>
        </View>
        <Lines accent={guide.accent} />
      </View>
      <View
        style={{
          width: 138,
          height: 7,
          borderBottomLeftRadius: 8,
          borderBottomRightRadius: 8,
          backgroundColor: '#9aa1b2',
        }}
      />
    </View>
  )
}

function Phone({ guide }: { guide: BankGuide }) {
  return (
    <View style={[DEVICE, { width: 58, height: 96, borderRadius: 13 }]}>
      <View
        style={{
          width: 18,
          height: 4,
          marginTop: 4,
          marginBottom: 16,
          borderRadius: 2,
          alignSelf: 'center',
          backgroundColor: mix(INK, PAPER, 0.4),
        }}
      />
      <Lines accent={guide.accent} />
    </View>
  )
}

/**
 * « Où ? »: its site or its app, asked first for every bank; the steps that
 * follow are that place's alone. Two bands in the bank's colour, a small
 * computer and a small phone standing in them: there will only ever be two
 * (the owner's choice, 2026-12-29). A place without steps says which one it
 * goes through.
 */
export function GuidePlaces({
  guide,
  onPick,
}: {
  guide: BankGuide
  onPick: (place: GuidePlace) => void
}) {
  const theme = useTheme()
  const ink = guideInk(guide.color)
  // A dark bank's colour would melt into the dark panel.
  const band = theme.dark ? mix(guide.color, PAPER, 0.82) : guide.color
  return (
    <View style={{ gap: 16 }}>
      {GUIDE_PLACES.map((place) => {
        const word = guidePlaceWord(place)
        const detour = guideDetour(guide, place)
        return (
          <Press
            key={place}
            sink={0.98}
            accessibilityLabel={detour ? `${word}, ${detour}` : word}
            onPress={() => {
              haptic.choice()
              onPick(place)
            }}
            style={{
              height: 104,
              paddingLeft: 20,
              paddingRight: 14,
              overflow: 'hidden',
              borderRadius: radii.card,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: band,
            }}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <T size={17} weight={600} color={ink}>
                {word}
              </T>
              {detour && (
                <T size={13} color={ink}>
                  {detour}
                </T>
              )}
            </View>
            <View
              style={{
                width: 138,
                paddingTop: 19,
                alignSelf: 'flex-start',
                alignItems: 'center',
              }}
            >
              {place === 'site' ? (
                <Computer guide={guide} />
              ) : (
                <Phone guide={guide} />
              )}
            </View>
          </Press>
        )
      })}
    </View>
  )
}
