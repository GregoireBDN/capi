import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  ArrowLeftRightIcon,
  CheckCheckIcon,
  TagIcon,
  XIcon,
  ZapIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import type {
  CategoryDto,
  TransactionDto,
  TransactionKind,
} from '#/api/types.gen'
import { plural } from '@capi/shared/plural'
import { CategoryPickerSheet } from '#/components/categories'
import type { BulkChanges } from './changes'
import { KIND_LABELS, TRANSACTION_KINDS } from '@capi/shared/transaction-labels'

interface BulkActionsBarProps {
  selected: readonly TransactionDto[]
  categories: readonly CategoryDto[]
  busy: boolean
  onApply: (changes: BulkChanges) => void
  onClear: () => void
}

/** Each action keeps one colour, so it is found without reading. */
const TONES = {
  primary: 'bg-primary/12 text-primary',
  info: 'bg-info/15 text-info-foreground dark:text-info',
  warning: 'bg-warning/20 text-warning-foreground dark:text-warning',
  success: 'bg-success/15 text-success-foreground dark:text-success',
} as const
/**
 * A key that cannot act is plain grey, never a washed-out colour (the owner,
 * 2026-12-27: a pale « Type » read badly).
 */
const UNAVAILABLE = 'bg-muted text-muted-foreground/70'

interface BarKeyProps extends ComponentProps<'button'> {
  tone: keyof typeof TONES
  icon: ReactNode
}

/**
 * One action of the bar: its icon and one word on a tile of its colour. On a
 * phone the four are tiles in two columns, on a computer pills on one line.
 */
function BarKey({ tone, icon, className, children, ...props }: BarKeyProps) {
  return (
    <button
      type="button"
      className={cn(
        'rounded-control focus-visible:ring-ring/85 flex h-10 min-w-0 items-center justify-center gap-1 px-1.5 text-[0.56rem] font-medium whitespace-nowrap outline-none select-none focus-visible:ring-3 disabled:pointer-events-none aria-pressed:ring-2 aria-pressed:ring-current @[14rem]:gap-1.5 @[14rem]:px-2 @[14rem]:text-[0.66rem] @xl:h-11 @xl:shrink-0 @xl:rounded-full @xl:px-3 @xl:text-xs [&_svg]:size-3.5 [&_svg]:shrink-0 @[14rem]:[&_svg]:size-4',
        props.disabled ? UNAVAILABLE : TONES[tone],
        className,
      )}
      {...props}
    >
      {icon}
      <span className="cap-trim">{children}</span>
    </button>
  )
}

/**
 * Actions on the selected transactions, docked at the bottom: ✕ and the
 * count, then four keys of one shape (the owner's « A · Quatre touches »,
 * 2026-12-26). On a phone the keys are four tinted tiles of one width, in
 * two columns under the count (his « 2 · Quatre tuiles »).
 */
export function BulkActionsBar({
  selected,
  categories,
  busy,
  onApply,
  onClear,
}: BulkActionsBarProps) {
  const allOneOff = selected.every((item) => item.isOneOff)
  const anyInReview = selected.some((item) => item.needsReview)
  // A categorized transaction has its category's kind (#368): the type is
  // changed alone only on uncategorized ones, else by choosing a category.
  const anyCategorized = selected.some((item) => item.categoryId !== null)
  const [picking, setPicking] = useState(false)
  const count = plural(
    selected.length,
    'opération sélectionnée',
    'opérations sélectionnées',
  )

  return (
    <div
      role="region"
      data-sticky-bottom-bar
      // A selection mode, like iOS: on a phone it takes the tab bar's place
      // (globals.css), so the list keeps its middle (#709).
      data-replaces-tab-bar
      aria-label="Actions groupées"
      className="glass-panel rounded-card sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 flex flex-col gap-1.5 p-1.5 @xl:p-2 @xl:flex-row short-screen:sm:flex-row @xl:items-center short-screen:sm:items-center @xl:gap-3 short-screen:sm:gap-3 @xl:rounded-full"
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          aria-label="Désélectionner"
          onClick={onClear}
          className="glass-fill touch-hitbox focus-visible:ring-ring/85 grid size-9 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-3 [&_svg]:size-4"
        >
          <XIcon />
        </button>
        <p className="min-w-0 truncate text-sm font-medium">
          {selected.length}{' '}
          <span className="sr-only">
            {selected.length > 1 ? 'opérations ' : 'opération '}
          </span>
          {selected.length > 1 ? 'sélectionnées' : 'sélectionnée'}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-1.5 @xl:ml-auto @xl:flex @xl:shrink-0 short-screen:sm:ml-auto short-screen:sm:flex short-screen:sm:shrink-0">
        <BarKey
          tone="primary"
          icon={<TagIcon />}
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => setPicking(true)}
        >
          Catégorie
        </BarKey>
        <CategoryPickerSheet
          open={picking}
          onOpenChange={setPicking}
          title="Classer dans"
          description={count}
          categories={categories}
          value={null}
          onPick={(categoryId) => onApply({ categoryId })}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <BarKey
              tone="info"
              icon={<ArrowLeftRightIcon />}
              title={
                anyCategorized
                  ? 'Le type vient de la catégorie : classez-les plutôt'
                  : undefined
              }
              disabled={busy || anyCategorized}
            >
              Type
            </BarKey>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top">
            {TRANSACTION_KINDS.map((kind: TransactionKind) => (
              <DropdownMenuItem key={kind} onSelect={() => onApply({ kind })}>
                {KIND_LABELS[kind]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <BarKey
          tone="warning"
          icon={<ZapIcon />}
          aria-pressed={allOneOff}
          disabled={busy}
          onClick={() => onApply({ isOneOff: !allOneOff })}
        >
          Exceptionnelle
        </BarKey>
        <BarKey
          tone="success"
          icon={<CheckCheckIcon />}
          disabled={busy || !anyInReview}
          onClick={() => onApply({ needsReview: false })}
        >
          Revue
        </BarKey>
      </div>
    </div>
  )
}
