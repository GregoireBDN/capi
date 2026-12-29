import { House } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { examplesFor } from '@capi/shared/conversation'
import { pageOf } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PAGE_ICONS } from '#/nav/page-icons'
import { Disc } from '#/ui/Disc'

/** A question to ask in one tap, a row of the empty panel. */
export interface ExampleRow {
  id: string
  name: string
  mark: ReactNode
  detail?: undefined
  question: string
}

/** What can be asked, before the first question (the owner, 2026-12-29). */
export function useExamples(): ExampleRow[] {
  const theme = useTheme()
  return examplesFor(useModules()).map(({ question, page, hue }) => {
    const known = pageOf(page)
    return {
      id: question,
      name: question,
      mark: (
        <Disc
          icon={known ? PAGE_ICONS[known] : House}
          color={theme[`chart${hue}`]}
          size={40}
        />
      ),
      question,
    }
  })
}
