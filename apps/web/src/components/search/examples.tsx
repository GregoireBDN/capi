import type { ReactNode } from 'react'
import { IconDisc } from '@capi/ui'
import { examplesFor } from '@capi/shared/conversation'
import { useModules } from '#/lib/modules'
import { pageIcon } from './page-icons'

/** A question to ask in one tap, a row of the empty panel. */
export interface ExampleEntry {
  id: string
  name: string
  mark: ReactNode
  detail?: undefined
  question: string
}

/** What can be asked, before the first question (the owner, 2026-12-29). */
export function useExamples(): ExampleEntry[] {
  return examplesFor(useModules()).map(({ question, page, hue }) => {
    const Icon = pageIcon(page)
    return {
      id: question,
      name: question,
      mark: (
        <IconDisc size="lg" color={`var(--chart-${hue})`} tone="tint">
          <Icon />
        </IconDisc>
      ),
      question,
    }
  })
}
