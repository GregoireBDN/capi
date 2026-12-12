import { useRegisterPageAction } from '#/components/app-shell'
import {
  BanknoteArrowUpIcon,
  SparklesIcon,
  TargetIcon,
  UsersIcon,
} from 'lucide-react'

interface BudgetPageActions {
  /** The month is loaded. */
  ready: boolean
  /** The month has no budget line yet (its empty state offers them). */
  empty: boolean
  canAddExpense: boolean
  canAddIncome: boolean
  /** A linked contact could share a budget (#562). */
  canShare: boolean
  open: {
    expense: () => void
    income: () => void
    targets: () => void
    plannedIncome: () => void
    shared: () => void
  }
}

/**
 * The budget page's « ⋮ » (#386): add a budget line or a planned income,
 * propose the month's targets or income, start a shared budget. « Préparer »
 * said nothing (owner, 2026-12-11): « Proposer les objectifs / les revenus »
 * says what the sheets do, and they live here with the page's other
 * actions rather than as buttons across the page. Returns whether « Ajouter
 * un budget » is in the menu (else the page shows its own button).
 */
export function useBudgetPageActions({
  ready,
  empty,
  canAddExpense,
  canAddIncome,
  canShare,
  open,
}: BudgetPageActions): boolean {
  const filled = ready && !empty
  const inMenu = useRegisterPageAction(
    filled
      ? {
          label: 'Ajouter un budget',
          icon: <TargetIcon />,
          primary: true,
          disabled: !canAddExpense,
          onSelect: open.expense,
        }
      : null,
  )
  useRegisterPageAction(
    filled
      ? {
          label: 'Proposer les objectifs',
          icon: <SparklesIcon />,
          onSelect: open.targets,
        }
      : null,
  )
  useRegisterPageAction(
    ready
      ? {
          label: 'Proposer les revenus',
          icon: <SparklesIcon />,
          onSelect: open.plannedIncome,
        }
      : null,
  )
  useRegisterPageAction(
    ready && canAddIncome
      ? {
          label: 'Prévoir un revenu',
          icon: <BanknoteArrowUpIcon />,
          onSelect: open.income,
        }
      : null,
  )
  useRegisterPageAction(
    canShare
      ? {
          label: 'Budget commun',
          icon: <UsersIcon />,
          onSelect: open.shared,
        }
      : null,
  )
  return inMenu
}
