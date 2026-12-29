import {
  ChoiceTiles,
  cn,
  PANEL_FIRST_ROW,
  Sheet,
  SheetContent,
  SheetHiddenBar,
  useIsMobile,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ArchiveIcon, ArchiveRestoreIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import type { CategoryDto } from '#/api/types.gen'
import { kindLocked } from '@capi/shared/categories'
import { TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import {
  FORM_SHEET_FORM,
  FormSheetBody,
  FormSheetSave,
} from '#/components/sheets'
import { DEFAULT_CATEGORY_ICON } from './category-icons'
import { KIND_TILES } from './CategoryPicker'
import { IdentityCard } from './IdentityCard'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { categoryUsageQuery } from './queries'
import { useCategoryActions } from './use-category-actions'
import type { CategoryDraft } from './use-category-actions'

const NAME_MAX = 100

interface CategoryEditorProps {
  /** The category to edit, or null for a new one. */
  category: CategoryDto | null
  /** « Supprimer » (an edit only): the page confirms. */
  onDelete: (category: CategoryDto) => void
}

/**
 * Adds or edits a category (#1286): its badge (a tap changes the icon) and its
 * name, the name and the colours to change under it (#1707), then its type.
 * A bottom sheet on phones, a modal otherwise.
 */
export function CategoryEditorSheet({
  open,
  onOpenChange,
  ...props
}: CategoryEditorProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'center'}
        // The bottom keys bring their own safe area.
        className="gap-0 overflow-hidden outline-none data-[side=bottom]:pb-0"
        // The panel, never the name: no keyboard before a tap on it.
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          ;(event.currentTarget as HTMLElement | null)?.focus()
        }}
      >
        {/* Mounted with the panel: a fresh form on every opening. */}
        <CategoryForm {...props} onClose={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  )
}

function CategoryForm({
  category,
  onDelete,
  onClose,
}: CategoryEditorProps & { onClose: () => void }) {
  const [draft, setDraft] = useState<CategoryDraft>({
    name: category?.name ?? '',
    kind: category?.kind ?? 'expense',
    color: category?.color ?? DEFAULT_CATEGORY_COLOR,
    icon: category ? category.icon : DEFAULT_CATEGORY_ICON,
  })
  const change = (part: Partial<CategoryDraft>) =>
    setDraft((current) => ({ ...current, ...part }))
  const kindLocked = useKindLocked(category)
  const { save, archive } = useCategoryActions(category, onClose)
  const complete = draft.name.trim() !== ''

  function submit(event: FormEvent) {
    event.preventDefault()
    if (complete) save.mutate(draft)
  }

  return (
    <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
      <SheetHiddenBar title={category ? 'Catégorie' : 'Nouvelle catégorie'} />
      <FormSheetBody
        className={cn(PANEL_FIRST_ROW, 'in-data-keyboard-open:pb-4!')}
      >
        <IdentityCard
          value={draft}
          unnamed="Nouvelle catégorie"
          placeholder="Loisirs"
          maxLength={NAME_MAX}
          onChange={change}
        />
        <ChoiceTiles
          aria-label="Type"
          options={TRANSACTION_KINDS.map((kind) => ({
            ...KIND_TILES[kind],
            disabled: kindLocked && kind !== draft.kind,
          }))}
          value={draft.kind}
          onValueChange={(kind) => change({ kind })}
        />
      </FormSheetBody>
      <FormSheetSave
        adding={!category}
        disabled={!complete || archive.isPending}
        loading={save.isPending}
        second={
          category
            ? [
                {
                  icon: category.archivedAt ? ArchiveRestoreIcon : ArchiveIcon,
                  label: category.archivedAt ? 'Restaurer' : 'Archiver',
                  variant: 'secondary',
                  disabled: archive.isPending,
                  onClick: () => archive.mutate(!category.archivedAt),
                },
                {
                  icon: Trash2Icon,
                  label: 'Supprimer',
                  variant: 'danger',
                  disabled: archive.isPending,
                  onClick: () => {
                    onClose()
                    onDelete(category)
                  },
                },
              ]
            : undefined
        }
      />
    </form>
  )
}

/**
 * The type of a category used by transactions or budgets cannot change (the
 * API refuses it): its other tiles are greyed, also until that is known.
 */
function useKindLocked(category: CategoryDto | null): boolean {
  const usage = useQuery(categoryUsageQuery(category?.id))
  return category !== null && kindLocked(usage.data)
}
