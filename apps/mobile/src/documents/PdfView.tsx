import { WebView } from 'react-native-webview'
import { useCovering } from '#/lib/covering'

/** The web view writes the accents of a file's name its own way. */
const same = (a: string, b: string) => {
  const plain = (url: string) => {
    try {
      return decodeURI(url).normalize('NFC')
    } catch {
      return url
    }
  }
  return a === b || plain(a) === plain(b)
}

/**
 * A PDF read in place by the phone's own viewer: asked from the API with
 * the session's cookies, never written to the phone's storage, or a file
 * brought into Capi and not filed yet (#1640). No script
 * runs in it and a link inside the file goes nowhere: every address passes
 * the web view's own list (what it refuses, it hands to Safari), and only
 * the file's is then let through.
 */
export function PdfView({
  source,
  still = false,
  onError,
}: {
  source: { uri: string; headers?: Record<string, string> }
  /** A picture of its first page: it does not scroll. */
  still?: boolean
  onError: () => void
}) {
  const covering = useCovering() !== null
  return (
    <WebView
      source={source}
      style={{
        flex: 1,
        backgroundColor: 'transparent',
        opacity: covering ? 0 : 1,
      }}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={({ url }) => same(url, source.uri)}
      scrollEnabled={!still}
      showsVerticalScrollIndicator={!still}
      javaScriptEnabled={false}
      domStorageEnabled={false}
      incognito
      cacheEnabled={false}
      sharedCookiesEnabled={false}
      thirdPartyCookiesEnabled={false}
      allowsLinkPreview={false}
      setSupportMultipleWindows={false}
      onError={onError}
      onHttpError={onError}
    />
  )
}
