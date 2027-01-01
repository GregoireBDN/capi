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
  field = false,
  group = false,
  noFigure = false,
  main = false,
}: {
  figure: HeadFigure | null
  /** What is under the title: words, or the month. */
  description: ReactNode
  /** Its own field takes the figure's place, as the magnifier. */
  field?: boolean
  /** One group at a time: its own key keeps the figure's place. */
  group?: boolean
  /** Its figure stays on the page. */
  noFigure?: boolean
  /** Its round key stays in the line while no figure takes the place. */
  main?: boolean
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
    /** The page's round key is beside the eye. */
    'data-adds'?: ''
    /** The magnifier comes from the page's own field. */
    'data-field'?: ''
  }
} {
  const figure = group || field || noFigure ? null : passed
  const own = typeof description === 'string' ? description : undefined
  const said = headWords({
    figure,
    month: Boolean(description) && own === undefined,
    words: own,
  })
  const value = figure?.value ?? null
  const words = said === own ? null : said
  return {
    value,
    words,
    marks: {
      'data-two-lines': mark(said !== null || Boolean(description)),
      'data-says': mark(words !== null),
      'data-shows': mark(value !== null),
      'data-group': mark(group),
      'data-adds': mark(main && value === null),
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
