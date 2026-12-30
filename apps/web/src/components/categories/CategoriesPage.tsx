import {
  useRegisterPageAction,
  useStuckSection,
  PageHeader,
} from '#/components/app-shell'
import { Button, ItemRow, Skeleton, cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon, TagIcon } from 'lucide-react'
import { useId, useState } from 'react'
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

type GroupKey = TransactionKind | 'archived'

/** A group's count and, for a kind, « + Ajouter »: a new category of it. */
function GroupEnd({
  title,
  count,
  onAdd,
}: {
  title: string
  count: number
  onAdd?: () => void
}) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <span className="text-muted-foreground text-xs tabular-nums">
        {count}
      </span>
      {onAdd && (
        <AddPill label={`Ajouter une catégorie, ${title}`} onClick={onAdd} />
      )}
    </span>
  )
}

interface GroupOf {
  key: GroupKey
  title: string
  categories: readonly CategoryDto[]
  /** « + Ajouter » at the title's end: a new category of this group. */
  onAdd?: () => void
}

/**
 * A titled group of categories: its name above, on the page, its count and
 * its « + Ajouter » at the end of the line (#1543), then one card per
 * category (direction E, #1097: titles above cards).
 */
function CategorySection({
  group,
  onEdit,
  onPlace,
}: {
  group: GroupOf
  onEdit: (category: CategoryDto) => void
  /** The title's element, for the header to take it once it has passed. */
  onPlace: (key: GroupKey, title: HTMLElement | null) => void
}) {
  const id = useId()
  const { key, title, categories } = group
  return (
    <section aria-labelledby={id}>
      <div ref={(element) => onPlace(key, element)}>
        <SectionTitle
          id={id}
          title={title}
          wrap
          end={
            <GroupEnd
              title={title}
              count={categories.length}
              onAdd={group.onAdd}
            />
          }
        />
      </div>
      {key === 'archived' && (
        <p className="text-muted-foreground px-1 pb-2 text-xs">
          Absentes des listes de choix ; leurs opérations, budgets et
          statistiques restent visibles.
        </p>
      )}
      {categories.length > 0 ? (
        <CategoryList
          label={key === 'archived' ? 'Catégories archivées' : title}
          categories={categories}
          onEdit={onEdit}
        />
      ) : (
        <p className="text-muted-foreground text-sm">Aucune catégorie.</p>
      )}
    </section>
  )
}

/**
 * The group passing under the header, a line of the folded header: its
 * name, its count, « + Ajouter » (the owner's « Le titre reste »,
 * 2026-12-30). Out of the readers' way: the group's own title says it.
 */
function StuckGroup({ group }: { group: GroupOf }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3">
      <span
        aria-hidden
        className="min-w-0 flex-1 truncate text-sm font-bold tracking-tight"
      >
        {group.title}
      </span>
      <GroupEnd
        title={group.title}
        count={group.categories.length}
        onAdd={group.onAdd}
      />
    </div>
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
  const groups: GroupOf[] = TRANSACTION_KINDS.map((kind) => ({
    key: kind,
    title: KIND_GROUP_LABELS[kind],
    categories: active.filter((category) => category.kind === kind),
    onAdd: () => edit(null, kind),
  }))
  if (archived.length > 0)
    groups.push({ key: 'archived', title: 'Archivées', categories: archived })
  const stuck = useStuckSection<GroupKey>()
  const under = groups.find((group) => group.key === stuck.current)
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
        stuck={under && <StuckGroup group={under} />}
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
          {groups.map((group) => (
            <CategorySection
              key={group.key}
              group={group}
              onEdit={edit}
              onPlace={stuck.place}
            />
          ))}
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
