import { useRegisterPageAction, PageHeader } from '#/components/app-shell'
import { Button, Card, CardContent, Skeleton, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon, TagIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import { KIND_GROUP_LABELS, TRANSACTION_KINDS } from '#/components/shared'
import { categoriesQuery } from '#/lib/queries'
import { AddCategorySheet } from './AddCategorySheet'
import { CategoryRow } from './CategoryRow'
import { DeleteCategoryDialog } from './DeleteCategoryDialog'
import { categoryErrorMessage } from './errors'

function CategoryList({
  label,
  categories,
  onDelete,
}: {
  label: string
  categories: readonly CategoryDto[]
  onDelete: (category: CategoryDto) => void
}) {
  return (
    <ul aria-label={label} className="divide-border -mx-3 space-y-1">
      {categories.map((category) => (
        <CategoryRow
          key={category.id}
          category={category}
          onDelete={onDelete}
        />
      ))}
    </ul>
  )
}

/**
 * A titled group of categories: its name and count above, on the page,
 * and the list in a card (direction E, #1097: titles above cards).
 */
function CategorySection({
  title,
  count,
  note,
  children,
}: {
  title: string
  count: number
  note?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="space-y-2">
      <div className="space-y-0.5 px-3">
        <h2 id={id} className="text-muted-foreground text-sm font-medium">
          {title} <span className="font-normal">({count})</span>
        </h2>
        {note && <p className="text-muted-foreground text-xs">{note}</p>}
      </div>
      <Card className="py-0">
        <CardContent className="py-3">{children}</CardContent>
      </Card>
    </section>
  )
}

/** The active categories of one kind (expenses, income or transfers). */
function KindCard({
  kind,
  categories,
  onDelete,
}: {
  kind: TransactionKind
  categories: readonly CategoryDto[]
  onDelete: (category: CategoryDto) => void
}) {
  return (
    <CategorySection title={KIND_GROUP_LABELS[kind]} count={categories.length}>
      {categories.length > 0 ? (
        <CategoryList
          label={KIND_GROUP_LABELS[kind]}
          categories={categories}
          onDelete={onDelete}
        />
      ) : (
        <p className="text-muted-foreground text-sm">Aucune catégorie.</p>
      )}
    </CategorySection>
  )
}

function ArchivedCard({
  categories,
  onDelete,
}: {
  categories: readonly CategoryDto[]
  onDelete: (category: CategoryDto) => void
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
        onDelete={onDelete}
      />
    </CategorySection>
  )
}

/**
 * Settings page of the categories: grouped by kind, renamed inline,
 * recoloured from the chart palette, added, archived and deleted (with
 * reassignment when they are in use).
 */
export function CategoriesPage() {
  const categories = useQuery({ ...categoriesQuery, staleTime: 0 })
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<CategoryDto | null>(null)

  const all = categories.data ?? []
  const active = all.filter((category) => !category.archivedAt)
  const archived = all.filter((category) => category.archivedAt)
  // In the page's « ⋮ » inside the shell (#386), not a bar at the bottom.
  const inMenu = useRegisterPageAction({
    label: 'Ajouter une catégorie',
    icon: <TagIcon />,
    primary: true,
    disabled: !categories.isSuccess,
    onSelect: () => setAdding(true),
  })

  return (
    <div className={cn('@container space-y-6', !inMenu && 'pb-24')}>
      <PageHeader
        title="Catégories"
        description="Touchez un nom pour le renommer, son icône pour changer sa couleur et son icône. Une catégorie archivée n’est plus proposée mais garde son historique."
      />

      {categories.isPending && (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
      {categories.isError && (
        <p role="alert" className="text-destructive text-sm">
          {categoryErrorMessage(categories.error)}
        </p>
      )}

      {/* Wide screens: the long expense list on the left, income,
          transfers and archived categories stacked on the right. */}
      {categories.isSuccess && (
        <div className="grid items-start gap-6 @4xl:grid-cols-2">
          {[TRANSACTION_KINDS.slice(0, 1), TRANSACTION_KINDS.slice(1)].map(
            (kinds, column) => (
              <div key={column} className="min-w-0 space-y-6">
                {kinds.map((kind) => (
                  <KindCard
                    key={kind}
                    kind={kind}
                    categories={active.filter(
                      (category) => category.kind === kind,
                    )}
                    onDelete={setDeleting}
                  />
                ))}
                {column === 1 && archived.length > 0 && (
                  <ArchivedCard categories={archived} onDelete={setDeleting} />
                )}
              </div>
            ),
          )}
        </div>
      )}

      {!inMenu && (
        <div
          data-sticky-bottom-bar
          className="sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 flex justify-end"
        >
          <Button
            className="w-full sm:w-auto"
            onClick={() => setAdding(true)}
            disabled={!categories.isSuccess}
          >
            <PlusIcon />
            Ajouter une catégorie
          </Button>
        </div>
      )}

      <AddCategorySheet open={adding} onOpenChange={setAdding} />
      <DeleteCategoryDialog
        category={deleting}
        categories={all}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
