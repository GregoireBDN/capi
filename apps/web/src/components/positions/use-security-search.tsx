import { heldText } from '@capi/shared/holding'
import { formatWholeEuros } from '@capi/shared/money'
import { shortName } from '@capi/shared/positions'
import { SEARCH_PAUSE_MS } from '@capi/shared/search-everything'
import { titleCode, titlesShown } from '@capi/shared/titles'
import type { Title } from '@capi/shared/titles'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import type { Holding, HoldingsSearch } from '#/components/steps'
import { securitySearchQuery } from './queries'
import { TitleBadge } from './TitleBadge'

/**
 * The shares and funds a typed name finds (#1955), once the typing pauses;
 * the most common ones while nothing is typed. Ready for `HoldingsList`.
 */
export function useSecuritySearch({
  placeholder = 'Nom, code ou ISIN',
  enabled = true,
  onPick,
  onByHand,
}: {
  placeholder?: string
  enabled?: boolean
  onPick: (title: Title) => void
  /** It is in no list: typed by hand. */
  onByHand: () => void
}) {
  const [typed, setTyped] = useState('')
  const text = typed.trim()
  const [asked, setAsked] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setAsked(text), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text])
  const answer = useQuery({ ...securitySearchQuery(asked), enabled })
  const found = titlesShown(answer.data ?? [], text)
  const search: HoldingsSearch = {
    placeholder,
    typed,
    onType: setTyped,
    found: found.map((title) => ({
      id: title.isin,
      badge: <TitleBadge title={title} />,
      name: shortName(title.name),
      detail: titleCode(title),
    })),
    // What is shown answers other words than the ones typed.
    waiting: text !== asked || answer.isPlaceholderData || answer.isPending,
    failed: answer.isError,
    onPick: (isin) => onPick(found.find((title) => title.isin === isin)!),
    otherwise: {
      label: 'Pas trouvé ? L’ajouter à la main',
      onSelect: onByHand,
    },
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
