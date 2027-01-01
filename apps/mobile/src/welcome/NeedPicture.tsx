import { formatWholeEuros } from '@capi/shared/money'
import type { DeckIcon, DeckPart } from '@capi/shared/welcome-deck'
import {
  Car,
  Check,
  Dumbbell,
  FileText,
  Music,
  Plane,
  Receipt,
  Tv,
  User,
  Wallet,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View, useWindowDimensions } from 'react-native'
import { Path, Svg } from 'react-native-svg'
import { PALE, mix, useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'

const ICONS: Record<DeckIcon, LucideIcon> = {
  music: Music,
  sport: Dumbbell,
  tv: Tv,
  person: User,
  plane: Plane,
  car: Car,
  receipt: Receipt,
  wallet: Wallet,
  file: FileText,
  check: Check,
}

/** A line of the conversation with an assistant. */
function Bubble({ text, asks }: { text: string; asks: boolean }) {
  const theme = useTheme()
  return (
    <View
      style={{
        alignSelf: asks ? 'flex-end' : 'flex-start',
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderRadius: 20,
        [asks ? 'borderBottomRightRadius' : 'borderBottomLeftRadius']: 6,
        backgroundColor: asks ? theme.primary : theme.card,
      }}
    >
      <T
        size={17}
        weight={500}
        color={asks ? theme.onPrimary : theme.foreground}
        maxFontSizeMultiplier={1}
      >
        {text}
      </T>
    </View>
  )
}

/** A row of the picture: what, and how much. */
function PictureRow({ part }: { part: Extract<DeckPart, { kind: 'row' }> }) {
  const theme = useTheme()
  return (
    <View
      style={{
        minHeight: 44,
        gap: 10,
        paddingHorizontal: 12,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.card,
      }}
    >
      <Disc icon={ICONS[part.icon]} color={theme.primary} size={30} />
      <T
        size={15.5}
        weight={600}
        numberOfLines={1}
        maxFontSizeMultiplier={1}
        style={{ flex: 1 }}
      >
        {part.label}
      </T>
      {part.cents !== undefined && (
        <T size={15.5} weight={600} tabular maxFontSizeMultiplier={1}>
          {formatWholeEuros(part.cents)}
        </T>
      )}
    </View>
  )
}

function Part({ part }: { part: DeckPart }) {
  const theme = useTheme()
  switch (part.kind) {
    case 'figure':
      return (
        <View>
          <T size={15} color={theme.muted} maxFontSizeMultiplier={1}>
            {part.label}
          </T>
          <T size={54} weight="figure" maxFontSizeMultiplier={1}>
            {formatWholeEuros(part.cents)}
          </T>
        </View>
      )
    case 'row':
      return <PictureRow part={part} />
    case 'bar':
      return (
        <SplitBar
          height={14}
          parts={[
            { key: 'done', value: part.share, color: theme.primary },
            {
              key: 'left',
              value: 1 - part.share,
              color: theme.primary,
              fill: 'pale',
            },
          ]}
        />
      )
    case 'curve':
      return (
        <Svg viewBox="0 0 300 90" width="100%" height={84}>
          <Path
            d="M4 80C50 74 60 50 100 54S160 64 190 36 250 30 296 8"
            stroke={theme.primary}
            strokeWidth={5}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      )
    case 'months':
      return (
        <>
          <T size={15} color={theme.muted} maxFontSizeMultiplier={1}>
            {part.label}
          </T>
          <View
            style={{
              height: 130,
              flexDirection: 'row',
              alignItems: 'flex-end',
              gap: 7,
            }}
          >
            {part.shares.map((share, month) => (
              <View
                key={month}
                style={{
                  flex: 1,
                  height: `${share * 100}%`,
                  borderRadius: 7,
                  backgroundColor:
                    share === 1
                      ? theme.primary
                      : mix(theme.primary, theme.background, PALE),
                }}
              />
            ))}
          </View>
        </>
      )
    case 'question':
    case 'answer':
      return <Bubble text={part.text} asks={part.kind === 'question'} />
  }
}

/** What a part of Capi gives, drawn with made-up figures. */
export function NeedPicture({ parts }: { parts: readonly DeckPart[] }) {
  // A short phone has no room for a figure and three rows.
  const short = useWindowDimensions().height < 760
  return parts.map(
    (part, index) =>
      !(short && index > 2 && part.kind === 'row') && (
        <Part key={index} part={part} />
      ),
  )
}
