import { Button, NativeSelect, NativeSelectOption } from '@capi/ui'
import { CheckIcon, TagIcon } from 'lucide-react'
import { useState } from 'react'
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
 * Actions on the selected transactions, docked at the bottom (one row that
 * scrolls sideways on short screens, e.g. a phone in landscape).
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

  return (
    <div
      role="region"
      data-sticky-bottom-bar
      // A selection mode, like iOS: on a phone it takes the tab bar's place
      // (globals.css), so the list keeps its middle (#709).
      data-replaces-tab-bar
      aria-label="Actions groupées"
      className="glass-panel short-screen:flex-row short-screen:items-center short-screen:overflow-x-auto short-screen:py-2 sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 flex flex-col gap-2 rounded-card p-3 @2xl:flex-row @2xl:flex-wrap @2xl:items-center @2xl:gap-3"
    >
      <div className="short-screen:shrink-0 flex items-center justify-between gap-2 @2xl:shrink-0 @2xl:justify-start">
        <p className="short-screen:whitespace-nowrap min-w-0 text-sm font-medium @2xl:whitespace-nowrap">
          {plural(
            selected.length,
            'opération sélectionnée',
            'opérations sélectionnées',
          )}
        </p>
        <Button size="sm" variant="secondary" ghost onClick={onClear}>
          Désélectionner
        </Button>
      </div>
      <div className="short-screen:flex short-screen:shrink-0 grid grid-cols-2 gap-2 @2xl:flex @2xl:min-w-0 @2xl:flex-1 @2xl:flex-wrap @2xl:items-center @2xl:justify-end">
        <Button
          size="sm"
          outline
          variant="secondary"
          iconStart={<TagIcon />}
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => setPicking(true)}
          className="short-screen:w-44 w-full @2xl:w-44"
        >
          Classer dans…
        </Button>
        <CategoryPickerSheet
          open={picking}
          onOpenChange={setPicking}
          title="Classer dans"
          description={plural(
            selected.length,
            'opération sélectionnée',
            'opérations sélectionnées',
          )}
          categories={categories}
          value={null}
          onPick={(categoryId) => onApply({ categoryId })}
        />
        <NativeSelect
          aria-label="Changer le type de la sélection"
          title={
            anyCategorized
              ? 'Le type vient de la catégorie : classez-les plutôt'
              : undefined
          }
          value=""
          disabled={busy || anyCategorized}
          className="short-screen:w-40 w-full @2xl:w-40"
          onChange={(event) => {
            if (event.target.value) {
              onApply({ kind: event.target.value as TransactionKind })
            }
          }}
        >
          <NativeSelectOption value="" disabled>
            Changer le type…
          </NativeSelectOption>
          {TRANSACTION_KINDS.map((kind) => (
            <NativeSelectOption key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button
          size="sm"
          outline
          variant="secondary"
          disabled={busy}
          onClick={() => onApply({ isOneOff: !allOneOff })}
        >
          {allOneOff ? 'Non exceptionnelles' : 'Exceptionnelles'}
        </Button>
        <Button
          size="sm"
          variant="success"
          outline
          iconStart={<CheckIcon />}
          disabled={busy || !anyInReview}
          onClick={() => onApply({ needsReview: false })}
        >
          Marquer revues
        </Button>
      </div>
    </div>
  )
}
