import { router, useLocalSearchParams } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { useEffect } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PdfView } from '#/documents/PdfView'
import { FILING } from '#/filing/leave'
import { useGathered } from '#/filing/shared-files'
import { keyOf } from '#/lib/phone-folders'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { RoundKey } from '#/ui/RoundKey'
import { barRoom } from '#/ui/TabBar'
import { T } from '#/ui/T'
import { toastFailed } from '#/ui/Toast'

const leave = () => router.dismissTo(FILING)

/** The PDF being filed (#1640), whole, before anything is sent. */
export default function FilingPage() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { key } = useLocalSearchParams<{ key: string }>()
  const file = useGathered().find((each) => keyOf(each) === key)
  const gone = !file
  useEffect(() => {
    if (gone) leave()
  }, [gone])
  if (!file) return null
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.background,
        paddingTop: insets.top + 8,
        paddingBottom: barRoom(insets.bottom),
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingBottom: 10,
        }}
      >
        <RoundKey
          kind="card"
          icon={ChevronLeft}
          label="Retour à Ranger"
          onPress={() => {
            haptic.key()
            leave()
          }}
        />
        <T
          size={20}
          weight={600}
          numberOfLines={1}
          accessibilityRole="header"
          style={{ flex: 1 }}
        >
          {file.name.replace(/\.pdf$/i, '')}
        </T>
      </View>
      <PdfView
        source={{ uri: file.uri }}
        onError={() => {
          toastFailed('Document illisible')
          leave()
        }}
      />
    </View>
  )
}
