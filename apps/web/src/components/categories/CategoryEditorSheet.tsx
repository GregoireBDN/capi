import {
  ChoiceTiles,
  cn,
  Sheet,
  SheetBar,
  SheetContent,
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
import { ColorPalette } from './ColorPalette'
import { IconBadgeField } from './IconBadgeField'
import { DEFAULT_CATEGORY_COLOR } from '@capi/shared/palette'
import { categoryUsageQuery } from './queries'
import { useCategoryActions } from './use-category-actions'
import type { CategoryDraft } from './use-category-actions'

const NAME_MAX = 100

/**
 * The name as big as fits beside the badge: the card's width less the badge
 * and the gaps, over its letters (about 0.56em each). Never under 16px, where
 * an iPhone zooms on the field.
 */
const nameSize = (name: string) =>
  `clamp(16px, calc((100cqi - 148px) / ${Math.max(name.length, 1) * 0.56}), 27px)`

interface CategoryEditorProps {
  /** The category to edit, or null for a new one. */
  category: CategoryDto | null
  /** « Supprimer » (an edit only): the page confirms. */
  onDelete: (category: CategoryDto) => void
}

/**
 * Adds or edits a category (#1286): a card tinted with its colour holds its
 * badge (a tap changes the icon), its name and the colours, then its type.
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
      <SheetBar title={category ? 'Catégorie' : 'Nouvelle catégorie'} />
      <FormSheetBody className="space-y-5 in-data-keyboard-open:pb-4!">
        <CategoryCard draft={draft} onChange={change} />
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

/** The category as it will look: badge and name on its colour, the colours. */
function CategoryCard({
  draft,
  onChange,
}: {
  draft: CategoryDraft
  onChange: (part: Partial<CategoryDraft>) => void
}) {
  return (
    <div className="card-surface rounded-card @container overflow-hidden">
      <div
        className="flex items-center gap-4 p-4 transition-colors"
        style={{
          backgroundColor: `color-mix(in srgb, ${draft.color} 18%, var(--card))`,
        }}
      >
        <IconBadgeField
          value={draft.icon}
          color={draft.color}
          onChange={(icon) => onChange({ icon })}
        />
        <input
          aria-label="Nom"
          placeholder="Nom"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={NAME_MAX}
          value={draft.name}
          onChange={(event) => onChange({ name: event.target.value })}
          style={{ fontSize: nameSize(draft.name) }}
          className={cn(
            'placeholder:text-muted-foreground h-[56px] w-full min-w-0 bg-transparent font-bold tracking-tight outline-none',
            'focus-visible:ring-ring/50 -mx-2 rounded-xl px-2 focus-visible:ring-[3px]',
          )}
        />
      </div>
      <div className="px-2 py-5">
        <ColorPalette
          grid
          label="Couleur"
          value={draft.color}
          onChange={(color) => onChange({ color })}
        />
      </div>
    </div>
  )
}
