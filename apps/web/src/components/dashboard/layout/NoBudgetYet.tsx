import { Button } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { ROUTES } from '#/lib/routes'

/**
 * « Ajouter un budget »: Budget's add sheet with « Suivre pendant le mois »
 * ticked (owner, 2026-12-11).
 */
export function AddTrackedBudget() {
  return (
    <Button asChild>
      <Link to={ROUTES.budget} search={{ ajouter: 'suivi' }}>
        <PlusIcon aria-hidden />
        Ajouter un budget
      </Link>
    </Button>
  )
}

/** « Budgets suivis » settings with no budget this month. */
export function NoBudgetYet() {
  return (
    <div className="space-y-3 px-1">
      <p className="text-muted-foreground text-sm">Aucun budget ce mois-ci.</p>
      <AddTrackedBudget />
    </div>
  )
}
