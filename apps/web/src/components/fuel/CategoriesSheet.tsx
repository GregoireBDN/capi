import {
  CategoryIcon,
  OptionRow,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from '#/lib/toast'
import type { FuelShareDto } from '#/api/types.gen'
import {
  afterFuelChanged,
  owedErrorMessage,
  updateFuelShare,
} from '#/components/owed'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
} from '#/components/sheets'
import { categoriesQuery } from '#/lib/queries'
import { fuelCandidates, toggledCategories } from '@capi/shared/fuel'

/** The categories whose expenses fill the pot, one tap each (#963). */
export function CategoryChoice({
  chosen,
  onToggle,
}: {
  chosen: readonly string[]
  onToggle: (id: string) => void
}) {
  const categories = useQuery(categoriesQuery)
  return (
    <div role="group" aria-label="Pleins" className="space-y-1">
      {fuelCandidates(categories.data ?? []).map((category) => (
        <OptionRow
          key={category.id}
          role="checkbox"
          aria-checked={chosen.includes(category.id)}
          selected={chosen.includes(category.id)}
          leading={<CategoryIcon icon={category.icon} color={category.color} />}
          label={category.name}
          onClick={() => onToggle(category.id)}
        />
      ))}
    </div>
  )
}

export function CategoriesSheet({
  share,
  open,
  onOpenChange,
}: {
  share: FuelShareDto
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (categoryIds: string[]) =>
      updateFuelShare(share.id, { categoryIds }),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const toggle = (id: string) => {
    // A pot is filled by one category at least.
    const next = toggledCategories(share.categoryIds, id)
    if (next) save.mutate(next)
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <SheetBar title="Pleins" />
        <FormSheetBody>
          <CategoryChoice chosen={share.categoryIds} onToggle={toggle} />
        </FormSheetBody>
      </SheetContent>
    </Sheet>
  )
}
