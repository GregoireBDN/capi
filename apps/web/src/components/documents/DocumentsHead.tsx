import { useQuery } from '@tanstack/react-query'
import { FolderLockIcon } from 'lucide-react'
import { menuPageLead, PageHeader } from '#/components/app-shell'
import { YearTitleKeys } from '#/components/month'
import { currentYear, documentYears, shownYear } from '@capi/shared/documents'

export { shownYear }
import { documentsQuery } from './queries'

/**
 * « Documents »' head, like « Bilan »'s (the owner, 2026-12-18: the year's
 * ‹ › belong level with the title, not above it): the tile back to the
 * menu, « Année 2026 » under the title and ‹ › at its end, once the open
 * vault holds documents.
 */
export function DocumentsHead({
  open,
  year,
  onYearChange,
}: {
  open: boolean
  year: number | null
  onYearChange: (year: number) => void
}) {
  const documents = useQuery({ ...documentsQuery, enabled: open })
  const docs = open ? (documents.data ?? []) : []
  const years = documentYears(docs)
  const shown = shownYear(docs, year)
  const any = docs.length > 0
  return (
    <PageHeader
      title="Documents"
      {...menuPageLead(<FolderLockIcon />)}
      description={any && <>Année {shown}</>}
      trailing={
        any && (
          <YearTitleKeys
            year={shown}
            min={Math.min(years.at(-1) ?? shown, shown)}
            max={Math.max(currentYear(), years.at(0) ?? shown)}
            onYearChange={onYearChange}
          />
        )
      }
    />
  )
}
