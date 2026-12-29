import { createElement } from 'react'

/** The browser build (screenshots only): the browser's own PDF viewer. */
export function PdfView({
  source,
}: {
  source: { uri: string; headers?: Record<string, string> }
  still?: boolean
  onError: () => void
}) {
  return createElement('iframe', {
    src: source.uri,
    title: 'Document',
    style: { flex: 1, border: 0, width: '100%', height: '100%' },
  })
}
