import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { headWords } from '@capi/shared/head-figure'
import type { HeadFigure } from '@capi/shared/head-figure'

/** How long the figure takes to leave (`globals.css`). */
const LEAVES_IN = 280

/** What a phone's folded header says beside the page's title (#1838). */
export function headLine({
  figure: passed,
  description,
  atRest = false,
  group,
}: {
  figure: HeadFigure | null
  /** What is under the title: words, or the month. */
  description: ReactNode
  /** It does not stay there (`descriptionAtRest`). */
  atRest?: boolean
  /** The group shown, whose own key keeps the figure's place. */
  group?: string
}): {
  value: string | null
  /** In place of the description. */
  words: string | null
  /** On the header, for `globals.css`. */
  marks: {
    /** Something is under the title. */
    'data-two-lines'?: ''
    /** `words` are said in place of the description. */
    'data-says'?: ''
    /** The figure is there: the eye stays alone beside it. */
    'data-shows'?: ''
    /** So it does beside the group's own key. */
    'data-group'?: ''
  }
} {
  const figure = group === undefined ? passed : null
  const kept = atRest ? undefined : description
  const own = typeof kept === 'string' ? kept : undefined
  const said = headWords({
    figure,
    month: Boolean(kept) && own === undefined,
    words: group ?? own,
  })
  const value = figure?.value ?? null
  const words = said === own ? null : said
  return {
    value,
    words,
    marks: {
      'data-two-lines': mark(said !== null || Boolean(kept)),
      'data-says': mark(words !== null),
      'data-shows': mark(value !== null),
      'data-group': mark(group !== undefined),
    },
  }
}

function mark(on: boolean): '' | undefined {
  return on ? '' : undefined
}

/** The figure shown, then the last one for as long as it takes to leave. */
export function useLeaving(value: string | null): string | null {
  const [last, setLast] = useState(value)
  useEffect(() => {
    if (value !== null) return setLast(value)
    const gone = setTimeout(() => setLast(null), LEAVES_IN)
    return () => clearTimeout(gone)
  }, [value])
  return value ?? last
}
