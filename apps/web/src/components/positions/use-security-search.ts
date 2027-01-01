import { SEARCH_PAUSE_MS } from '@capi/shared/search-everything'
import { titlesShown } from '@capi/shared/titles'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { securitySearchQuery } from './queries'

/**
 * The shares and funds a typed name finds (#1955), once the typing pauses;
 * the most common ones while nothing is typed.
 */
export function useSecuritySearch(typed: string, enabled = true) {
  const text = typed.trim()
  const [asked, setAsked] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setAsked(text), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text])
  const search = useQuery({ ...securitySearchQuery(asked), enabled })
  return {
    found: titlesShown(search.data ?? [], text),
    /** What is shown answers other words than the ones typed. */
    waiting: text !== asked || search.isPlaceholderData || search.isPending,
    failed: search.isError,
  }
}
