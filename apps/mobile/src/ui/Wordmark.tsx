import wordmark from '../../assets/brand/wordmark.png'
import wordmarkDark from '../../assets/brand/wordmark-dark.png'
import { Image } from 'react-native'
import { useTheme } from '#/lib/theme'

/**
 * « Capi » as written (« Étroit avec le point », the web's `capi-nom.svg`
 * drawn at 779 × 479): on the signed-out screens and at every page's top.
 */
export function Wordmark({ width = 115 }: { width?: number }) {
  const theme = useTheme()
  return (
    <Image
      source={theme.dark ? wordmarkDark : wordmark}
      accessibilityLabel="Capi"
      style={{ width, height: width * (479 / 779) }}
    />
  )
}
