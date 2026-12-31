import { cn } from '@capi/ui/lib/utils'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  RotateCwIcon,
  Undo2Icon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import type { TransactionKind } from '#/api/types.gen'
import { REFUND_LABEL } from '@capi/shared/refunds'
import type { EditFields } from '@capi/shared/transaction-edit'
import type { Step } from './manual-steps'

/**
 * Adding from the tab bar's « + » (#1242): the kind is chosen at the top of
 * the amount, never from a menu first. Other places that add keep their
 * kind (an envelope, a card, the budget).
 */
const ChooseKindContext = createContext(false)

/** Gives the editors below it the kind switch while adding. */
export const ChooseKindProvider = ChooseKindContext.Provider

/**
 * The switch for the editor's bar: adding from the « + », on the amount
 * only (the later steps say the kind in their title).
 */
export function useKindSwitch(at: {
  adding: boolean
  step: Step
  fields: Pick<EditFields, 'kind' | 'direction'>
  onChange: (kind: TransactionKind) => void
}): ReactNode | undefined {
  const chooseKind = useContext(ChooseKindContext)
  if (!chooseKind || !at.adding || at.step !== 'amount') return undefined
  const { kind, direction } = at.fields
  return (
    <ManualKindSwitch
      kind={kind}
      refund={kind === 'expense' && direction === 'in'}
      onChange={at.onChange}
    />
  )
}

/**
 * The owner's icons (#1242, « 1 · Flèches »): money going out, money
 * coming in, and one arrow turning for money that stays in his accounts.
 */
const KINDS: readonly {
  kind: TransactionKind
  label: string
  icon: LucideIcon
}[] = [
  { kind: 'expense', label: 'Dépense', icon: ArrowUpRightIcon },
  { kind: 'income', label: 'Revenu', icon: ArrowDownLeftIcon },
  { kind: 'transfer', label: 'Virement', icon: RotateCwIcon },
]
const REFUND = { label: REFUND_LABEL, icon: Undo2Icon }

/**
 * « Dépense · Revenu · Virement » in the title's place: the chosen kind is
 * a blue pill with its word, the two others round grey icons (the owner,
 * 2026-12-20: calm colours, the chosen one blue with white text).
 */
function ManualKindSwitch({
  kind,
  refund,
  onChange,
}: {
  kind: TransactionKind
  /**
   * Money in filed in an expense category (#1834): « Remboursement », in the
   * place of money coming in.
   */
  refund: boolean
  onChange: (kind: TransactionKind) => void
}) {
  const shown = refund ? 'income' : kind
  return (
    <div
      role="radiogroup"
      aria-label="Type d’opération"
      className="flex items-center gap-[6px] max-[359px]:gap-[4px]"
    >
      {KINDS.map(({ kind: each, ...own }) => {
        const chosen = each === shown
        const { label, icon: Icon } = chosen && refund ? REFUND : own
        return (
          <button
            key={each}
            type="button"
            role="radio"
            aria-checked={chosen}
            aria-label={label}
            onClick={() => {
              if (!chosen) onChange(each)
            }}
            className={cn(
              'flex h-[44px] shrink-0 items-center justify-center rounded-full transition-colors',
              'focus-visible:ring-ring/50 outline-none focus-visible:ring-3',
              '[&_svg]:size-[19px] [&_svg]:[stroke-width:2.2]',
              chosen
                ? 'bg-primary text-primary-foreground gap-[6px] pr-[16px] pl-[12px] text-[16px] font-semibold max-[359px]:pr-[12px] max-[359px]:pl-[10px] max-[359px]:text-[15px]'
                : 'bg-muted text-muted-foreground hover:text-foreground w-[44px]',
            )}
          >
            <Icon aria-hidden />
            {chosen && <span aria-hidden>{label}</span>}
          </button>
        )
      })}
    </div>
  )
}
