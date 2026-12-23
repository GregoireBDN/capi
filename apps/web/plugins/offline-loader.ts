import {
  THEME_INIT_SCRIPT,
  ZOD_JITLESS_SCRIPT,
} from '../src/lib/inline-scripts'

/** The parts of a client build output read here. */
interface BuiltFile {
  type: 'chunk' | 'asset'
  fileName: string
  isEntry?: boolean
}

/**
 * `/offline.js` (#1295): what `offline.html`, a file without hashed names,
 * loads to open the add screen: the app's inline head scripts, its style
 * sheets, then its entry (`src/client.tsx`), which sees the page it is on.
 * All of it is in the precached shell.
 */
export function offlineLoader(files: readonly BuiltFile[]): string {
  const entries = files.filter((file) => file.type === 'chunk' && file.isEntry)
  if (entries.length !== 1) {
    throw new Error(`Expected one client entry, got ${entries.length}`)
  }
  const styles = files
    .filter((file) => file.fileName.endsWith('.css'))
    .map((file) => `/${file.fileName}`)
  return `${ZOD_JITLESS_SCRIPT}
${THEME_INIT_SCRIPT}
await Promise.all(${JSON.stringify(styles)}.map((href) => new Promise((resolve, reject) => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = href
  link.onload = resolve
  link.onerror = reject
  document.head.append(link)
})))
await import(${JSON.stringify(`/${entries[0].fileName}`)})
`
}
