import { EmptyState, Skeleton } from '@capi/ui'
import type { FeedbackState } from '@capi/shared/feedback'
import { MessageSquareTextIcon } from 'lucide-react'
import { useState } from 'react'
import type { FeedbackDto } from '#/api/types.gen'
import { LoadError } from '#/components/errors'
import { Page, Section } from '../pages/parts'
import { ADMIN_PAGES } from '../paths'
import { FeedbackPanel } from './FeedbackPanel'
import { FeedbackRow } from './FeedbackRow'
import { useFeedback } from './queries'

const GROUPS: readonly { state: FeedbackState; name: string }[] = [
  { state: 'new', name: 'Nouveaux' },
  { state: 'todo', name: 'À faire' },
  { state: 'done', name: 'Réglés' },
]

/** Retours (#1688): what the testers sent, to sort and settle. */
export function FeedbackPage() {
  const { data, error, refetch } = useFeedback()
  const left = data?.filter(({ state }) => state !== 'done').length
  return (
    <Page
      page={ADMIN_PAGES.feedback}
      description={left ? `${left} à traiter` : undefined}
    >
      {data ? (
        <Groups list={data} />
      ) : error ? (
        <LoadError error={error} onRetry={refetch} />
      ) : (
        <div role="status" aria-label="Chargement" className="space-y-3">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="rounded-card h-48" />
        </div>
      )}
    </Page>
  )
}

function Groups({ list }: { list: readonly FeedbackDto[] }) {
  const [shown, setShown] = useState<FeedbackDto | null>(null)
  const [open, setOpen] = useState(false)
  const now = new Date()
  if (list.length === 0)
    return (
      <EmptyState
        icon={<MessageSquareTextIcon />}
        title="Pas encore de retour"
      />
    )
  return (
    <>
      {GROUPS.map(({ state, name }) => {
        const rows = list.filter((feedback) => feedback.state === state)
        if (rows.length === 0) return null
        return (
          <Section
            key={state}
            title={name}
            end={
              <span className="text-muted-foreground text-sm tabular-nums">
                {rows.length}
              </span>
            }
          >
            <ul aria-label={name} className="card-surface rounded-card p-1">
              {rows.map((feedback) => (
                <li key={feedback.id}>
                  <FeedbackRow
                    feedback={feedback}
                    now={now}
                    onOpen={() => {
                      setShown(feedback)
                      setOpen(true)
                    }}
                  />
                </li>
              ))}
            </ul>
          </Section>
        )
      })}
      <FeedbackPanel
        feedback={shown}
        now={now}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  )
}
