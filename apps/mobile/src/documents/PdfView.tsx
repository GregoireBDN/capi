import { WebView } from 'react-native-webview'

/**
 * A PDF read in place by the phone's own viewer: asked from the API with
 * the session's cookies, never written to the phone's storage. No script
 * runs in it and a link inside the file goes nowhere: every address passes
 * the web view's own list (what it refuses, it hands to Safari), and only
 * the file's is then let through.
 */
export function PdfView({
  source,
  onError,
}: {
  source: { uri: string; headers?: Record<string, string> }
  onError: () => void
}) {
  return (
    <WebView
      source={source}
      style={{ flex: 1, backgroundColor: 'transparent' }}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={({ url }) => url === source.uri}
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
