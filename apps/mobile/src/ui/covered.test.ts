import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = path.resolve(import.meta.dirname, '..')
/** Draw nothing of the user's, or are the covered ones themselves. */
const ALLOWED = [
  'ui/T.tsx',
  'ui/HiddenAmount.tsx',
  'ui/covered.tsx',
  'ui/ErrorScreen.tsx',
  'feedback/CoverPage.tsx',
  'feedback/TellPage.tsx',
  'app/retour.tsx',
]
const NATIVE = /import \{([^}]*)\} from 'react-native(?:-svg|-webview)?'/g
const SHOWS = /\b(Text|TextInput|Image|SvgXml|WebView)\b/
/** Cover themselves (`useCovering`). */
const COVERED = ['crypto/CoinLogo.tsx', 'documents/PdfView.tsx']
/** Draw a brand's logo, which names a subscription. */
const BRANDS = ['subscriptions/Mark.tsx', 'search/mosaic/drawings.tsx']

describe('what a tester’s picture covers (#1687)', () => {
  it('texts, fields and images go through T and ui/covered', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx'))
      .filter((file) => ![...ALLOWED, ...COVERED].includes(file))
    const direct = files.filter((file) => {
      const code = readFileSync(path.join(SRC, file), 'utf8')
      return [...code.matchAll(NATIVE)].some(([, names]) => SHOWS.test(names))
    })
    expect(direct).toEqual([])
  })

  it.each([...COVERED, ...BRANDS])('%s covers itself', (file) => {
    expect(readFileSync(path.join(SRC, file), 'utf8')).toContain('useCovering')
  })
})
