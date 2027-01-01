import { useQuery } from '@tanstack/react-query'
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { useState } from 'react'
import type { ComponentProps } from 'react'
import type { CategoryDto, TransactionKind } from '#/api/types.gen'
import { kindLocked } from '@capi/shared/categories'
import { HalfFormSheet } from '#/components/sheets'
import { colorPages } from './ColorPalette'
import type { ColorStep } from './ColorPalette'
import { DEFAULT_CATEGORY_ICON } from './category-icons'
import { KindRow, kindPage } from './KindRow'
import { IdentityCard } from './IdentityCard'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { categoryUsageQuery } from './queries'
import { useCategoryActions } from './use-category-actions'
import type { CategoryDraft } from './use-category-actions'

const NAME_MAX = 100

interface CategoryEditorProps {
  /** The category to edit, or null for a new one. */
  category: CategoryDto | null
  /** The group a new one was added from (« + Ajouter » beside « Revenus »). */
  kind?: TransactionKind
  /** « Supprimer » (an edit only): the page confirms. */
  onDelete: (category: CategoryDto) => void
}

const draftOf = ({
  category,
  kind = 'expense',
}: Pick<CategoryEditorProps, 'category' | 'kind'>): CategoryDraft => ({
  name: category?.name ?? '',
  kind: category?.kind ?? kind,
  color: category?.color ?? DEFAULT_CATEGORY_COLOR,
  icon: category ? category.icon : DEFAULT_CATEGORY_ICON,
})

/** What is being typed, fresh on every opening, and the page shown over it. */
function useDraft(open: boolean, props: CategoryEditorProps) {
  const [draft, setDraft] = useState(() => draftOf(props))
  const [shown, setShown] = useState<'kind' | ColorStep | null>(null)
  // Before the panel is drawn, or it would open on the last one's values.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setDraft(draftOf(props))
      setShown(null)
    }
  }
  const change = (part: Partial<CategoryDraft>) =>
    setDraft((current) => ({ ...current, ...part }))
  return { draft, change, shown, setShown }
}

/** « Archiver » (or « Restaurer ») and « Supprimer », under the main key. */
const footKeys = (
  { archivedAt }: CategoryDto,
  keys: { disabled: boolean; onArchive: () => void; onDelete: () => void },
): ComponentProps<typeof HalfFormSheet>['second'] => [
  {
    icon: archivedAt ? ArchiveRestoreIcon : ArchiveIcon,
    label: archivedAt ? 'Restaurer' : 'Archiver',
    variant: 'secondary',
    disabled: keys.disabled,
    onClick: keys.onArchive,
  },
  {
    icon: Trash2Icon,
    label: 'Supprimer',
    variant: 'danger',
    disabled: keys.disabled,
    onClick: keys.onDelete,
  },
]

/**
 * Adds or edits a category (#1286): its badge (a tap changes the icon) and its
 * name, then a line each for the name, the colour and the type (#1707, #1519):
 * the last two open a page of the same panel. A bottom sheet on phones, a
 * modal otherwise.
 */
export function CategoryEditorSheet({
  open,
  onOpenChange,
  ...props
}: CategoryEditorProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { category, onDelete } = props
  const { draft, change, shown, setShown } = useDraft(open, props)
  const close = () => onOpenChange(false)
  const locked = useKindLocked(category, open)
  const { save, archive } = useCategoryActions(category, close)
  const pages = {
    ...colorPages({
      value: draft.color,
      icon: draft.icon,
      onShow: setShown,
      onPick: (color) => change({ color }),
    }),
    kind: kindPage({
      value: draft.kind,
      onBack: () => setShown(null),
      onPick: (kind) => change({ kind }),
    }),
  }
  return (
    <HalfFormSheet
      open={open}
      onClose={close}
      title={category ? 'Catégorie' : 'Nouvelle catégorie'}
      description="Son nom, son icône, sa couleur et son type."
      card
      main={category ? undefined : { icon: PlusIcon, label: 'Ajouter' }}
      disabled={draft.name.trim() === '' || archive.isPending}
      loading={save.isPending}
      onSubmit={() => save.mutate(draft)}
      page={shown ? pages[shown] : undefined}
      second={
        category
          ? footKeys(category, {
              disabled: archive.isPending,
              onArchive: () => archive.mutate(!category.archivedAt),
              onDelete: () => {
                close()
                onDelete(category)
              },
            })
          : undefined
      }
    >
      <IdentityCard
        value={draft}
        unnamed="Nouvelle catégorie"
        placeholder="Loisirs"
        maxLength={NAME_MAX}
        onChange={change}
        onColor={() => setShown('color')}
      >
        <KindRow
          value={draft.kind}
          locked={locked}
          onOpen={() => setShown('kind')}
        />
      </IdentityCard>
    </HalfFormSheet>
  )
}

/**
 * The type of a category used by transactions or budgets cannot change (the
 * API refuses it): its line opens nothing, also until that is known.
 */
function useKindLocked(category: CategoryDto | null, open: boolean): boolean {
  const usage = useQuery({
    ...categoryUsageQuery(category?.id),
    enabled: open && category !== null,
  })
  return category !== null && kindLocked(usage.data)
}
