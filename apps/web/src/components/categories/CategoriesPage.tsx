import { useRegisterPageAction, PageHeader } from '#/components/app-shell'
import { Button, ItemRow, Skeleton, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon, TagIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import {
  KIND_GROUP_LABELS,
  TRANSACTION_KINDS,
} from '@capi/shared/transaction-labels'
import { categoriesQuery } from '#/lib/queries'
import { LoadError } from '#/components/errors'
import { AddPill, SectionTitle } from '#/components/shared'
import { CategoryAvatar } from './category-icons'
import { CategoryEditorSheet } from './CategoryEditorSheet'
import { DeleteCategoryDialog } from './DeleteCategoryDialog'

function CategoryList({
  label,
  categories,
  onEdit,
}: {
  label: string
  categories: readonly CategoryDto[]
  onEdit: (category: CategoryDto) => void
}) {
  return (
    // One card per category (the owner, 2026-12-18), like Réglages' rows.
    <ul aria-label={label} className="space-y-2">
      {categories.map((category) => (
        <li key={category.id}>
          <ItemRow
            variant="card"
            leading={<CategoryAvatar category={category} />}
            title={category.name}
            wrapTitle
            onClick={() => onEdit(category)}
          />
        </li>
      ))}
    </ul>
  )
}

/**
 * A titled group of categories: its name above, on the page, its count at
 * the end of the line (#1543), then one card per category (direction E, #1097: titles above cards).
 */
function CategorySection({
  title,
  count,
  note,
  onAdd,
  children,
}: {
  title: string
  count: number
  note?: string
  /** « + Ajouter » at the title's end: a new category of this group. */
  onAdd?: () => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      {/* The title stays in sight under the page's header while its rows
          scroll (the owner's « Le titre reste », 2026-12-30): « + Ajouter »
          is always at hand, with no key at the bottom. */}
      <div className="bg-background sticky top-(--page-header,0px) z-[5] -mx-4 px-4 pb-1 sm:-mx-6 sm:px-6">
        <SectionTitle
          id={id}
          title={title}
          wrap
          end={
            <span className="flex shrink-0 items-center gap-2">
              <span className="text-muted-foreground text-xs tabular-nums">
                {count}
              </span>
              {onAdd && (
                <AddPill
                  label={`Ajouter une catégorie, ${title}`}
                  onClick={onAdd}
                />
              )}
            </span>
          }
        />
      </div>
      {note && (
        <p className="text-muted-foreground px-1 pb-2 text-xs">{note}</p>
      )}
      {children}
    </section>
  )
}

/** The active categories of one kind (expenses, income or transfers). */
function KindCard({
  kind,
  categories,
  onEdit,
  onAdd,
}: {
  kind: TransactionKind
  categories: readonly CategoryDto[]
  onEdit: (category: CategoryDto) => void
  onAdd: () => void
}) {
  return (
    <CategorySection
      title={KIND_GROUP_LABELS[kind]}
      count={categories.length}
      onAdd={onAdd}
    >
      {categories.length > 0 ? (
        <CategoryList
          label={KIND_GROUP_LABELS[kind]}
          categories={categories}
          onEdit={onEdit}
        />
      ) : (
        <p className="text-muted-foreground text-sm">Aucune catégorie.</p>
      )}
    </CategorySection>
  )
}

function ArchivedCard({
  categories,
  onEdit,
}: {
  categories: readonly CategoryDto[]
  onEdit: (category: CategoryDto) => void
}) {
  return (
    <CategorySection
      title="Archivées"
      count={categories.length}
      note="Absentes des listes de choix ; leurs opérations, budgets et statistiques restent visibles."
    >
      <CategoryList
        label="Catégories archivées"
        categories={categories}
        onEdit={onEdit}
      />
    </CategorySection>
  )
}

/**
 * Settings page of the categories, grouped by kind, each group with its
 * « + Ajouter » beside its name. A tap opens one panel to
 * edit, archive or delete it (#1286); deleting one in use asks where its
 * content goes.
 */
export function CategoriesPage() {
  const categories = useQuery({ ...categoriesQuery, staleTime: 0 })
  const [editorOpen, setEditorOpen] = useState(false)
  // Null for a new one; kept while the panel closes.
  const [editing, setEditing] = useState<CategoryDto | null>(null)
  const [deleting, setDeleting] = useState<CategoryDto | null>(null)

  // The group « + Ajouter » was tapped beside; the menu's adds an expense.
  const [addingKind, setAddingKind] = useState<TransactionKind>('expense')

  const edit = (
    category: CategoryDto | null,
    kind: TransactionKind = 'expense',
  ) => {
    setEditing(category)
    setAddingKind(kind)
    setEditorOpen(true)
  }

  const all = categories.data ?? []
  const active = all.filter((category) => !category.archivedAt)
  const archived = all.filter((category) => category.archivedAt)
  // In the page's « ⋮ » inside the shell (#386), not a bar at the bottom.
  const inMenu = useRegisterPageAction({
    label: 'Ajouter une catégorie',
    icon: <TagIcon />,
    primary: true,
    disabled: !categories.isSuccess,
    onSelect: () => edit(null),
  })

  return (
    <div className={cn('@container space-y-6', !inMenu && 'pb-24')}>
      <PageHeader title="Catégories" />

      {categories.isPending && (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
      {categories.isError && (
        <LoadError
          error={categories.error}
          onRetry={() => categories.refetch()}
        />
      )}

      {/* One column on every screen (the owner's rule, #540). */}
      {categories.isSuccess && (
        <div className="grid items-start gap-4">
          {[TRANSACTION_KINDS.slice(0, 1), TRANSACTION_KINDS.slice(1)].map(
            (kinds, column) => (
              <div key={column} className="min-w-0 space-y-4">
                {kinds.map((kind) => (
                  <KindCard
                    key={kind}
                    kind={kind}
                    categories={active.filter(
                      (category) => category.kind === kind,
                    )}
                    onEdit={edit}
                    onAdd={() => edit(null, kind)}
                  />
                ))}
                {column === 1 && archived.length > 0 && (
                  <ArchivedCard categories={archived} onEdit={edit} />
                )}
              </div>
            ),
          )}
        </div>
      )}

      {!inMenu && (
        <div className="sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 flex justify-end">
          <Button
            className="w-full sm:w-auto"
            onClick={() => edit(null)}
            disabled={!categories.isSuccess}
          >
            <PlusIcon />
            Ajouter une catégorie
          </Button>
        </div>
      )}

      <CategoryEditorSheet
        open={editorOpen}
        onOpenChange={setEditorOpen}
        category={editing}
        kind={addingKind}
        onDelete={setDeleting}
      />
      <DeleteCategoryDialog
        category={deleting}
        categories={all}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
