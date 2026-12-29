import { useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { PdfView } from './PdfView'

/** The width a page is read at, before it is drawn smaller. */
const READ_AT = 390

/**
 * The top of a PDF's first page, as a sheet of paper: read by the phone at a
 * readable width, then drawn at the size asked. It takes no touch.
 */
export function PdfPage({
  uri,
  width,
  height,
  radius,
  onError,
}: {
  uri: string
  width: number
  height: number
  radius: number
  onError?: () => void
}) {
  const theme = useTheme()
  const [failed, setFailed] = useState(false)
  const scale = width / READ_AT
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        borderRadius: radius,
        // Paper: white in the dark too.
        backgroundColor: '#ffffff',
        boxShadow: theme.shadow,
      }}
    >
      <View style={{ flex: 1, borderRadius: radius, overflow: 'hidden' }}>
        {!failed && (
          <View
            style={{
              width: READ_AT,
              height: height / scale,
              transformOrigin: 'top left',
              transform: [{ scale }],
            }}
          >
            <PdfView
              still
              source={{ uri }}
              onError={() => {
                setFailed(true)
                onError?.()
              }}
            />
          </View>
        )}
      </View>
    </View>
  )
}
