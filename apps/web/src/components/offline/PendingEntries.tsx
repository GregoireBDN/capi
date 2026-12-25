import { Card, ConfirmDialog, ItemRow } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import type { CategoryDto } from '#/api/types.gen'
import { CategoryAvatar } from '#/components/categories'
import { SectionTitle } from '#/components/shared'
import { Amount, TransactionEditor } from '#/components/transactions'
import { removeEntry } from '#/lib/offline/queue'
import type { PendingEntry } from '#/lib/offline/queue'
import { useSavedLists } from '#/lib/offline/use-saved-lists'
import { pendingLine } from '@capi/shared/offline-queue'
import { categoriesQuery } from '#/lib/queries'
import { pendingQuery } from './pending-query'

/**
 * « En attente » (#1294): what was noted without a connection and is still on
 * this phone, in no total. A tap corrects it. Nothing when nothing waits.
 */
export function PendingEntries({ userId }: { userId: string }) {
  const titleId = useId()
  const pending = useQuery(pendingQuery(userId)).data ?? []
  const known = useQuery(categoriesQuery).data
  const saved = useSavedLists(pending.length > 0 && !known)
  const categories = known ?? saved?.categories ?? []
  const [editing, setEditing] = useState<PendingEntry | null>(null)
  const [removing, setRemoving] = useState<PendingEntry | null>(null)
  if (pending.length === 0) return null
  return (
    <section aria-labelledby={titleId} className="space-y-1">
      <SectionTitle id={titleId} title="En attente" />
      <Card className="gap-0 px-1 py-1">
        <ul>
          {pending.map((entry) => (
            <PendingLine
              key={entry.id}
              entry={entry}
              category={categories.find(
                (option) => option.id === entry.fields.categoryId,
              )}
              onEdit={() => setEditing(entry)}
            />
          ))}
        </ul>
      </Card>
      <TransactionEditor
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
        initialKind={editing?.fields.kind}
        pending={
          editing
            ? { entry: editing, onRemove: () => setRemoving(editing) }
            : undefined
        }
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        onConfirm={async () => {
          if (removing) await removeEntry(removing.id)
          setRemoving(null)
          setEditing(null)
        }}
        variant="danger"
        title="Supprimer cette opération ?"
        description="Elle ne sera pas envoyée à Capi."
        confirmLabel="Supprimer"
      />
    </section>
  )
}

function PendingLine({
  entry,
  category,
  onEdit,
}: {
  entry: PendingEntry
  category: CategoryDto | undefined
  onEdit: () => void
}) {
  const line = pendingLine(entry, category?.name)
  return (
    <li>
      <ItemRow
        leading={<CategoryAvatar category={category ?? null} />}
        title={line.name}
        subtitle={
          line.refused ? (
            <span className="text-destructive font-medium">{line.under}</span>
          ) : (
            line.under
          )
        }
        amount={<Amount cents={line.signedCents} />}
        chevron="none"
        onClick={onEdit}
      />
    </li>
  )
}
