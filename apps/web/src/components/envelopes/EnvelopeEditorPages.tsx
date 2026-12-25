import { Button, cn, SETTING_GROUP_CLASS } from '@capi/ui'
import { CheckIcon, Trash2Icon } from 'lucide-react'
import type { CategoryDto } from '#/api/types.gen'
import { CategoryAvatar } from '#/components/categories'
import {
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'

/**
 * « Paie pour » (#1271): the expense categories whose spending the envelope
 * pays, ticked; an archived one stays only while it is ticked.
 */
export function PaysPage({
  categories,
  value,
  onChange,
}: {
  categories: readonly CategoryDto[]
  value: readonly string[]
  onChange: (categoryIds: string[]) => void
}) {
  const offered = categories.filter(
    (category) =>
      category.kind === 'expense' &&
      (category.archivedAt === null || value.includes(category.id)),
  )
  return (
    <SheetScroll className="basis-0! px-4 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <ul aria-label="Paie pour" className={cn(SETTING_GROUP_CLASS, 'py-1.5')}>
        {offered.map((category) => {
          const ticked = value.includes(category.id)
          return (
            <li key={category.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={ticked}
                onClick={() =>
                  onChange(
                    ticked
                      ? value.filter((id) => id !== category.id)
                      : [...value, category.id],
                  )
                }
                className="rounded-control hover:bg-muted/60 focus-visible:ring-ring/50 mx-1.5 flex min-h-[52px] w-[calc(100%-0.75rem)] items-center gap-3 px-2 text-left text-[16px] outline-none focus-visible:ring-[3px]"
              >
                <CategoryAvatar category={category} className="shrink-0" />
                <span
                  className={cn(
                    'min-w-0 flex-1 py-1.5 leading-tight break-words',
                    ticked && 'font-semibold',
                  )}
                >
                  {category.name}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    'grid size-[24px] shrink-0 place-items-center rounded-[8px]',
                    ticked
                      ? 'bg-primary text-primary-foreground'
                      : 'ring-muted-foreground/60 ring-2 ring-inset',
                  )}
                >
                  {ticked && (
                    <CheckIcon className="size-[15px]" strokeWidth={3} />
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </SheetScroll>
  )
}

/** What deleting does, before it is done. */
export function DeleteEnvelopePage({
  loading,
  onDelete,
}: {
  loading: boolean
  onDelete: () => void
}) {
  return (
    <>
      <SheetScroll className="px-5 pt-1 pb-3">
        <p className="text-[16px] leading-snug">
          Son argent redevient « libre ». Les dépenses qu’elle a payées restent
          dans leur mois.
        </p>
      </SheetScroll>
      <FormSheetFooter>
        <Button
          type="button"
          variant="danger"
          className={FORM_SHEET_KEY}
          loading={loading}
          onClick={onDelete}
        >
          {!loading && <Trash2Icon aria-hidden />}
          Supprimer
        </Button>
      </FormSheetFooter>
    </>
  )
}
