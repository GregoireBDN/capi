import {
  CategoryIcon,
  OptionRow,
  Sheet,
  SheetBar,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { CategoryDto, FuelShareDto } from '#/api/types.gen'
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

/** The expense categories, fuel-like names first (Carburant, Essence…). */
export function fuelCandidates(categories: readonly CategoryDto[]) {
  const fuelLike = (category: CategoryDto) =>
    /carbu|essence|gasoil|diesel|fuel|plein/i.test(category.name)
  return categories
    .filter((category) => category.kind === 'expense')
    .sort((a, b) => Number(fuelLike(b)) - Number(fuelLike(a)))
}

/** Whether a category's name says fuel: picked at the start. */
export function looksLikeFuel(category: CategoryDto): boolean {
  return /carbu|essence|gasoil|diesel|fuel/i.test(category.name)
}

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
    const next = share.categoryIds.includes(id)
      ? share.categoryIds.filter((other) => other !== id)
      : [...share.categoryIds, id]
    // A pot is filled by one category at least.
    if (next.length > 0) save.mutate(next)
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
