import { heldText } from '@capi/shared/holding'
import { formatWholeEuros } from '@capi/shared/money'
import { shortName } from '@capi/shared/positions'
import { SEARCH_PAUSE_MS } from '@capi/shared/search-everything'
import { titleCode } from '@capi/shared/titles'
import type { Title } from '@capi/shared/titles'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import type { Holding, HoldingsSearch } from '#/components/steps'
import { securitySearchQuery } from './queries'
import { TitleBadge } from './TitleBadge'

const rows = new WeakMap<Title, Holding>()

/** A title found, as a row: the same one each time, drawn once. */
function titleRow(title: Title): Holding {
  const row = rows.get(title) ?? {
    id: title.isin,
    badge: <TitleBadge title={title} />,
    name: shortName(title.name),
    detail: titleCode(title),
  }
  rows.set(title, row)
  return row
}

/**
 * The shares and funds a typed name finds (#1955), once the typing pauses;
 * every one, the most common first, while nothing is typed. The list has no
 * end to wait for (the owner, 2027-01-02: « une liste infinie, la page qui
 * précharge »): the next page is asked well before the last row.
 */
export function useSecuritySearch({
  placeholder = 'Nom, code ou ISIN',
  enabled = true,
  onPick,
}: {
  placeholder?: string
  enabled?: boolean
  onPick: (title: Title) => void
}) {
  const [typed, setTyped] = useState('')
  const text = typed.trim()
  const [asked, setAsked] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setAsked(text), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text])
  const answer = useInfiniteQuery({
    ...securitySearchQuery(asked),
    enabled,
  })
  const { data } = answer
  const found = useMemo(
    () => data?.pages.flatMap(({ items }) => items) ?? [],
    [data],
  )
  // What is shown answers other words than the ones typed.
  const waiting = text !== asked || answer.isPlaceholderData || answer.isPending
  const goesOn =
    answer.hasNextPage &&
    !waiting &&
    !answer.isFetching &&
    !answer.isFetchNextPageError
  const search: HoldingsSearch = {
    placeholder,
    typed,
    onType: setTyped,
    found: found.map(titleRow),
    onMore: goesOn ? () => void answer.fetchNextPage() : undefined,
    waiting,
    failed: answer.isLoadingError,
    onPick: (isin) => onPick(found.find((title) => title.isin === isin)!),
  }
  return {
    search,
    typed,
    /** As on a first opening. */
    clear: () => setTyped(''),
  }
}

/** A title already there, as a row of `HoldingsList`. */
export const heldTitle = (line: PositionLineDto): Holding => ({
  id: line.isin,
  badge: <TitleBadge title={line} />,
  name: shortName(line.name),
  detail: heldText(line.quantity, line.priceEur),
  amount:
    line.valueCents === null ? 'Sans prix' : formatWholeEuros(line.valueCents),
})
