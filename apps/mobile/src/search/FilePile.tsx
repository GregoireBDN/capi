import { isPdfFile, isPhotoFile } from '@capi/shared/import-queue'
import { givenTitle } from '@capi/shared/given-files'
import { Sheet as Table } from 'lucide-react-native'
import { View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { PdfPage } from '#/documents/PdfPage'
import type { Added } from '#/filing/look'
import { PhotoPage } from '#/filing/PhotoPage'
import type { PickedFile } from '#/lib/pick-files'
import { ink, useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { POINT, ROUND } from './bubble'

const WIDTH = 196
const ALONE = { width: 140, height: 180, radius: 10 }
const AMONG = { width: 96, height: 136, radius: 9 }
/** Where each page of a few lies, as held in a hand; the first on top. */
const FANNED = [
  { left: (WIDTH - AMONG.width) / 2, top: 16, turn: '0deg' },
  { left: 10, top: 28, turn: '-8deg' },
  { left: WIDTH - AMONG.width - 10, top: 28, turn: '8deg' },
]

/**
 * What the user gave Capi, as their message (#1676, the owner's « Dans la
 * conversation »): on the right, blue, the top of each page and its name.
 */
export function FilePile({ files }: { files: readonly Added[] }) {
  const theme = useTheme()
  const alone = files.length === 1
  const size = alone ? ALONE : AMONG
  const title = givenTitle(files.map(({ file }) => file))
  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      accessible
      accessibilityLabel={alone ? `${title}, fichier donné à Capi` : title}
      style={{
        alignSelf: 'flex-end',
        width: WIDTH,
        overflow: 'hidden',
        borderRadius: ROUND,
        borderBottomRightRadius: POINT,
        backgroundColor: theme.primary,
      }}
    >
      <View style={{ height: 132, overflow: 'hidden' }}>
        {files.slice(0, FANNED.length).map(({ key, file }, at) => (
          <View
            key={key}
            style={{
              position: 'absolute',
              zIndex: FANNED.length - at,
              top: FANNED[at].top,
              left: alone ? (WIDTH - size.width) / 2 : FANNED[at].left,
              transform: [{ rotate: FANNED[at].turn }],
            }}
          >
            <Top file={file} {...size} />
          </View>
        ))}
      </View>
      <T
        size={16}
        weight={600}
        color={theme.onPrimary}
        numberOfLines={2}
        style={{ paddingHorizontal: 14, paddingVertical: 10 }}
      >
        {title}
      </T>
    </Animated.View>
  )
}

/** The top of its page: a PDF's first one, a photo, a table. */
function Top({
  file,
  ...size
}: { file: PickedFile } & Record<'width' | 'height' | 'radius', number>) {
  const theme = useTheme()
  if (isPhotoFile(file)) return <PhotoPage uri={file.uri} {...size} />
  if (isPdfFile(file)) return <PdfPage uri={file.uri} {...size} />
  return (
    <View
      style={{
        width: size.width,
        height: size.height,
        borderRadius: size.radius,
        alignItems: 'center',
        paddingTop: 34,
        // Paper: white in the dark too.
        backgroundColor: '#ffffff',
      }}
    >
      <Table size={40} color={ink(theme.chart3, theme)} strokeWidth={1.6} />
    </View>
  )
}
