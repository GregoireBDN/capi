import { useRegisterPageAction, PageHeader } from '#/components/app-shell'
import {
  Button,
  ItemRow,
  SegmentedControl,
  SegmentedControlItem,
  Skeleton,
  cn,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon, TagIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import {
  KIND_GROUP_LABELS,
  KIND_TAB_LABELS,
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

/** The categories of the tab shown, then its archived ones, apart. */
function KindCategories({
  kind,
  categories,
  onEdit,
}: {
  kind: TransactionKind
  categories: readonly CategoryDto[]
  onEdit: (category: CategoryDto) => void
}) {
  const archivedId = useId()
  const own = categories.filter((category) => category.kind === kind)
  const active = own.filter((category) => !category.archivedAt)
  const archived = own.filter((category) => category.archivedAt)
  return (
    <>
      {active.length > 0 ? (
        <CategoryList
          label={KIND_GROUP_LABELS[kind]}
          categories={active}
          onEdit={onEdit}
        />
      ) : (
        <p className="text-muted-foreground text-sm">Aucune catégorie.</p>
      )}
      {archived.length > 0 && (
        <section aria-labelledby={archivedId}>
          <SectionTitle id={archivedId} title="Archivées" />
          <p className="text-muted-foreground px-1 pb-2 text-xs">
            Absentes des listes de choix ; leurs opérations, budgets et
            statistiques restent visibles.
          </p>
          <CategoryList
            label="Catégories archivées"
            categories={archived}
            onEdit={onEdit}
          />
        </section>
      )}
    </>
  )
}

/**
 * Settings page of the categories, one kind at a time under three tabs,
 * with one « + Ajouter » at the title's end that never leaves and adds to
 * the kind shown (the owner's « Onglets », 2026-12-31). A tap opens one
 * panel to edit, archive or delete a category (#1286); deleting one in use
 * asks where its content goes.
 */
export function CategoriesPage() {
  const categories = useQuery({ ...categoriesQuery, staleTime: 0 })
  const [editorOpen, setEditorOpen] = useState(false)
  // Null for a new one; kept while the panel closes.
  const [editing, setEditing] = useState<CategoryDto | null>(null)
  const [deleting, setDeleting] = useState<CategoryDto | null>(null)

  const [kind, setKind] = useState<TransactionKind>('expense')

  const edit = (category: CategoryDto | null) => {
    setEditing(category)
    setEditorOpen(true)
  }

  // In the page's « ⋮ » inside the shell too (#386).
  const inMenu = useRegisterPageAction({
    label: 'Ajouter une catégorie',
    icon: <TagIcon />,
    primary: true,
    disabled: !categories.isSuccess,
    onSelect: () => edit(null),
  })

  return (
    <div className={cn('@container space-y-6', !inMenu && 'pb-24')}>
      <PageHeader
        title="Catégories"
        group={{
          shown: kind,
          tabs: (
            <SegmentedControl
              fullWidth
              aria-label="Type de catégorie"
              value={kind}
              onValueChange={setKind}
            >
              {TRANSACTION_KINDS.map((each) => (
                <SegmentedControlItem key={each} value={each}>
                  {KIND_TAB_LABELS[each]}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          ),
          end: (
            <AddPill
              label={`Ajouter une catégorie, ${KIND_GROUP_LABELS[kind]}`}
              onClick={() => edit(null)}
            />
          ),
        }}
      />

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
        <div className="space-y-4">
          <KindCategories
            kind={kind}
            categories={categories.data}
            onEdit={edit}
          />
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
        kind={kind}
        onDelete={setDeleting}
      />
      <DeleteCategoryDialog
        category={deleting}
        categories={categories.data ?? []}
        onClose={() => setDeleting(null)}
      />
    </div>
  )
}
