import { Card, ConfirmDialog, ItemRow } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import type { CategoryDto } from '#/api/types.gen'
import { CategoryAvatar } from '#/components/categories'
import { SectionTitle } from '#/components/shared'
import { Amount, TransactionEditor } from '#/components/transactions'
import { currentDay } from '@capi/shared/calendar'
import { removeEntry } from '#/lib/offline/queue'
import type { PendingEntry, Refusal } from '#/lib/offline/queue'
import { useSavedLists } from '#/lib/offline/use-saved-lists'
import { formatShortDay } from '@capi/shared/period'
import { categoriesQuery } from '#/lib/queries'
import { pendingQuery } from './pending-query'

/** What to correct in a refused entry, short enough for a 320px row. */
function refusalText({ message }: Refusal): string {
  if (message?.includes('categoryId')) return 'Catégorie ?'
  if (message?.includes('capped')) return 'Plafond ?'
  if (message?.includes('account')) return 'Compte ?'
  if (message?.includes('future')) return 'Date ?'
  return 'À corriger'
}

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
  const { fields, refusal } = entry
  const name = fields.label ?? category?.name ?? 'Opération'
  const day = formatShortDay(fields.bookingDate, currentDay().slice(0, 4))
  return (
    <li>
      <ItemRow
        leading={<CategoryAvatar category={category ?? null} />}
        title={name}
        subtitle={
          refusal ? (
            <span className="text-destructive font-medium">
              {refusalText(refusal)}
            </span>
          ) : (
            day
          )
        }
        amount={
          <Amount
            cents={
              fields.direction === 'in'
                ? fields.amountCents
                : -fields.amountCents
            }
          />
        }
        chevron="none"
        onClick={onEdit}
      />
    </li>
  )
}
