import { currentDay } from '@capi/shared/calendar'
import { waitingLine } from '@capi/shared/document-filing'
import type { TodoLine } from '@capi/shared/todos'
import { IconDisc, ItemRow } from '@capi/ui'
import { useNavigate } from '@tanstack/react-router'
import { FolderInputIcon } from 'lucide-react'
import { ROUTES } from '#/lib/routes'
import { useFilingRun } from './filing-run'

/** The documents not filed yet (#1647), a line of « À faire »; none: null. */
export function useWaitingDocuments(): {
  line: TodoLine
  to: typeof ROUTES.importDocuments | typeof ROUTES.importFiling
} | null {
  const { documents, stage, cameAt } = useFilingRun()
  if (documents.length === 0) return null
  return {
    line: waitingLine(
      documents.length,
      currentDay(new Date(cameAt)),
      currentDay(),
    ),
    to: stage === 'list' ? ROUTES.importDocuments : ROUTES.importFiling,
  }
}

/** The same on Relevés, which comes back to them. */
export function WaitingDocuments() {
  const navigate = useNavigate()
  const waiting = useWaitingDocuments()
  if (!waiting) return null
  const { line, to } = waiting
  return (
    <ItemRow
      variant="card"
      leading={
        <IconDisc color="var(--primary)" tone="tint" size="lg">
          <FolderInputIcon />
        </IconDisc>
      }
      title={line.title}
      subtitle={line.aside}
      amount={line.count}
      onClick={() => void navigate({ to })}
    />
  )
}
