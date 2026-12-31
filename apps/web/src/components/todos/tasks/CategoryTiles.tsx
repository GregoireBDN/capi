import { categoryIconComponent, IconDisc } from '@capi/ui'
import { categoryChoices } from '@capi/shared/category-choices'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { useQuery } from '@tanstack/react-query'
import { EllipsisIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { CategoryDto } from '#/api/types.gen'
import {
  CategoryPickerSheet,
  manualSuggestionsQuery,
} from '#/components/categories'
import { categoriesQuery } from '#/lib/queries'

/**
 * The likeliest categories of an operation, one tap each, in their own
 * colour (the owner, 2026-12-31: all blue but the categories), and « Autre »
 * for every one of them.
 */
export function CategoryTiles({
  label,
  categoryId,
  moneyIn,
  kinds,
  disabled,
  onPick,
}: {
  /** The merchant, as shown: its usual category comes first. */
  label: string
  categoryId: string | null
  moneyIn: boolean
  /** Those « Autre » offers; all of them by default. */
  kinds?: readonly TransactionKind[]
  disabled: boolean
  onPick: (category: CategoryDto) => void
}) {
  const [open, setOpen] = useState(false)
  const kind = moneyIn ? 'income' : 'expense'
  const categories = useQuery(categoriesQuery).data ?? []
  const habits = useQuery(manualSuggestionsQuery(kind)).data
  const choices = categoryChoices({
    label,
    categoryId,
    kind,
    habits,
    categories,
  })
  return (
    <div className="grid w-full grid-cols-2 gap-[10px] @[460px]:grid-cols-4">
      {choices.map((category) => {
        const Icon = categoryIconComponent(category.icon)
        return (
          <Tile
            key={category.id}
            name={category.name}
            color={category.color ?? 'var(--primary)'}
            icon={<Icon aria-hidden />}
            disabled={disabled}
            onClick={() => onPick(category)}
          />
        )
      })}
      <Tile
        name="Autre"
        color="var(--primary)"
        icon={<EllipsisIcon aria-hidden />}
        disabled={disabled}
        opens
        onClick={() => setOpen(true)}
      />
      <CategoryPickerSheet
        open={open}
        onOpenChange={setOpen}
        title="Catégorie"
        description={label}
        categories={categories}
        value={categoryId}
        kinds={kinds}
        moneyIn={moneyIn}
        onPick={(_, category) => onPick(category)}
      />
    </div>
  )
}

function Tile({
  name,
  color,
  icon,
  disabled,
  opens = false,
  onClick,
}: {
  name: string
  color: string
  icon: ReactNode
  disabled: boolean
  /** It opens the panel of every category. */
  opens?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-haspopup={opens ? 'dialog' : undefined}
      onClick={onClick}
      className="bg-primary/12 hover:bg-primary/18 focus-visible:ring-ring/50 flex min-h-[82px] min-w-0 flex-col items-center justify-center gap-[7px] rounded-[20px] px-[6px] py-[9px] outline-none focus-visible:ring-[3px] active:scale-[0.98] disabled:opacity-60 motion-reduce:active:scale-100"
    >
      <IconDisc
        color={color}
        tone="solid"
        className="size-[38px] [&_svg]:size-[21px]"
      >
        {icon}
      </IconDisc>
      <span className="line-clamp-2 max-w-full text-[16px] leading-tight font-semibold break-words">
        {name}
      </span>
    </button>
  )
}
