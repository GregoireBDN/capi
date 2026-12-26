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

/**
 * Each action keeps one colour, so it is found without reading: on a phone
 * the colour is the disc's, the word stays in the text colour; on a computer
 * the whole pill is tinted.
 */
const TONES = {
  primary: {
    ink: 'text-primary',
    word: '@xl:text-primary',
    fill: 'bg-primary/12',
    pill: '@xl:bg-primary/12',
  },
  info: {
    ink: 'text-info-foreground dark:text-info',
    word: '@xl:text-info-foreground dark:@xl:text-info',
    fill: 'bg-info/15',
    pill: '@xl:bg-info/15',
  },
  warning: {
    ink: 'text-warning-foreground dark:text-warning',
    word: '@xl:text-warning-foreground dark:@xl:text-warning',
    fill: 'bg-warning/25',
    pill: '@xl:bg-warning/20',
  },
  success: {
    ink: 'text-success-foreground dark:text-success',
    word: '@xl:text-success-foreground dark:@xl:text-success',
    fill: 'bg-success/15',
    pill: '@xl:bg-success/15',
  },
} as const

interface BarKeyProps extends ComponentProps<'button'> {
  tone: keyof typeof TONES
  icon: ReactNode
}

/**
 * One action of the bar: on a phone its icon on a tinted disc over one word;
 * on a computer the icon before the word in a tinted pill. The four are the
 * same size and shape.
 */
function BarKey({ tone, icon, className, children, ...props }: BarKeyProps) {
  const { ink, word, fill, pill } = TONES[tone]
  return (
    <button
      type="button"
      className={cn(
        'group/key rounded-control focus-visible:ring-ring/85 flex min-w-11 shrink-0 flex-col items-center justify-center gap-1.5 py-1 text-[0.55rem] font-medium whitespace-nowrap outline-none select-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-40 @xl:min-h-11 @xl:shrink-0 @xl:flex-row @xl:gap-2 @xl:rounded-full @xl:px-3 @xl:text-xs',
        pill,
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'grid size-8 place-items-center rounded-full group-aria-pressed/key:ring-2 group-aria-pressed/key:ring-current @xl:size-auto @xl:bg-transparent @xl:ring-0 [&_svg]:size-[1.125rem] @xl:[&_svg]:size-4',
          ink,
          fill,
        )}
      >
        {icon}
      </span>
      <span className={cn('cap-trim', word)}>{children}</span>
    </button>
  )
}

/**
 * Actions on the selected transactions, docked at the bottom: ✕ and the
 * count, then four keys of one shape (the owner's « A · Quatre touches »,
 * 2026-12-26). On a phone the keys are a row of tinted discs, each over its word, under
 * the count.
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
      className="glass-panel rounded-card sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 flex flex-col gap-1 p-2 @xl:flex-row short-screen:sm:flex-row @xl:items-center short-screen:sm:items-center @xl:gap-3 short-screen:sm:gap-3 @xl:rounded-full"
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
      <div className="flex items-start justify-between @xl:ml-auto short-screen:sm:ml-auto @xl:shrink-0 short-screen:sm:shrink-0 @xl:justify-end short-screen:sm:gap-1 @xl:gap-1.5">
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
