import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { headWords } from '@capi/shared/head-figure'
import type { HeadFigure } from '@capi/shared/head-figure'

/** How long the figure takes to leave (`globals.css`). */
const LEAVES_IN = 280

/** What a phone's folded header says beside the page's title (#1838). */
export function headLine({
  figure: passed,
  field = false,
  description,
  atRest = false,
  group = false,
}: {
  figure: HeadFigure | null
  /** The page's field is there, in place of the title and of any figure. */
  field?: boolean
  /** What is under the title: words, or the month. */
  description: ReactNode
  /** It does not stay there (`descriptionAtRest`). */
  atRest?: boolean
  /** One group at a time: its own key keeps the figure's place. */
  group?: boolean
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
    /** And beside the page's field. */
    'data-field'?: ''
  }
} {
  const figure = group || field ? null : passed
  const kept = atRest ? undefined : description
  const own = typeof kept === 'string' ? kept : undefined
  const said = headWords({
    figure,
    month: Boolean(kept) && own === undefined,
    words: own,
  })
  const value = figure?.value ?? null
  const words = said === own ? null : said
  return {
    value,
    words,
    marks: {
      'data-two-lines': mark(said !== null || Boolean(kept) || field),
      'data-says': mark(words !== null),
      'data-shows': mark(value !== null || field),
      'data-group': mark(group),
      'data-field': mark(field),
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
