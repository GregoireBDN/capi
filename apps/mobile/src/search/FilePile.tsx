import { givenSheets, SHEET, SHEET_MARKS } from '@capi/shared/given-sheets'
import type { GivenSheet } from '@capi/shared/given-sheets'
import { View } from 'react-native'
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated'
import { Circle, Path, Rect, Svg } from 'react-native-svg'
import type { Added } from '#/filing/look'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { POINT, ROUND } from './bubble'

/** Over that, smaller sheets: the bubble stays a message. */
const FEW = 3
const SIZE = 17
const ASIDE = 13
const TONES = {
  orange: 'posterOrange',
  pink: 'posterPink',
  yellow: 'posterYellow',
  green: 'posterGreen',
  violet: 'posterViolet',
} as const

/** The sheets land one after the other. */
const landing = (at: number) =>
  ZoomIn.springify()
    .damping(12)
    .stiffness(190)
    .mass(0.6)
    .delay(80 + at * 60)

/**
 * What the user gave Capi, as their message (#1676, the owner's « Dans la
 * conversation » and « Une ligne par fichier »): on the right, blue, a small
 * sheet in full colour and its name, a line each.
 */
export function FilePile({ files }: { files: readonly Added[] }) {
  const theme = useTheme()
  const { sheets, others } = givenSheets(files)
  const few = files.length <= FEW
  const width = few ? 38 : 30
  const said = [...sheets.map(({ name }) => name), others].filter(Boolean)
  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      accessible
      accessibilityLabel={`${said.join(', ')}, donné à Capi`}
      style={{
        alignSelf: 'flex-end',
        maxWidth: '82%',
        gap: few ? 10 : 8,
        paddingVertical: 12,
        paddingLeft: 14,
        paddingRight: 20,
        borderRadius: ROUND,
        borderBottomRightRadius: POINT,
        backgroundColor: theme.primary,
      }}
    >
      {sheets.map(({ given, name, kind, tone }, at) => (
        <View
          key={given.key}
          style={{ flexDirection: 'row', alignItems: 'center', gap: ASIDE }}
        >
          <Animated.View entering={landing(at)}>
            <Sheet kind={kind} tone={tone} width={width} />
          </Animated.View>
          <T
            size={SIZE}
            weight={600}
            color={theme.onPrimary}
            numberOfLines={2}
            style={{ flexShrink: 1 }}
          >
            {name}
          </T>
        </View>
      ))}
      {others && (
        <T
          size={SIZE}
          weight={600}
          color={theme.onPrimary}
          style={{ paddingLeft: width + ASIDE }}
        >
          {others}
        </T>
      )}
    </Animated.View>
  )
}

/** What it is, drawn: lines of text, a table, a photo. */
function Sheet({
  kind,
  tone,
  width,
}: Pick<GivenSheet<Added>, 'kind' | 'tone'> & { width: number }) {
  const theme = useTheme()
  const white = theme.posterForeground
  return (
    <Svg
      width={width}
      height={(width * SHEET.height) / SHEET.width}
      viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
    >
      <Path d={SHEET.paper} fill={theme[TONES[tone]]} />
      {kind === 'photo' ? (
        <>
          <Circle {...SHEET.sun} fill={theme.posterYellow} />
          <Path d={SHEET.hills} fill={white} opacity={0.9} />
        </>
      ) : (
        SHEET_MARKS[kind].map(({ strong, ...mark }) => (
          <Rect
            key={`${mark.x} ${mark.y}`}
            {...mark}
            fill={tone === 'yellow' ? theme.posterInk : white}
            opacity={strong ? 1 : SHEET.faded}
          />
        ))
      )}
      <Path d={SHEET.fold} fill={white} opacity={0.9} />
    </Svg>
  )
}
