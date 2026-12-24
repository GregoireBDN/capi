import { router } from 'expo-router'
import type { PlanKind } from '@capi/shared/budget-plan'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import { haptic } from '#/lib/haptics'
import { setSearch } from '#/operations/search'

/** What the `/prevoir` panel opens on. */
export interface PlanParams {
  kind: PlanKind
  month: string
  /** The category it is about; without one, a new plan chooses it first. */
  category?: string
  /** A new budget starts « Suivre sur l’accueil » ticked. */
  tracked?: '1'
  /** Straight on its form, past the line's months. */
  on?: 'form'
}

/** A budget or a planned income: its panel, in the page's month. */
export function openPlan(params: PlanParams, replace = false) {
  haptic.open()
  const to = { pathname: '/prevoir', params: { ...params } }
  if (replace) router.replace(to)
  else router.push(to)
}

/** « Proposer les objectifs » or « Proposer les revenus ». */
export function openProposals(kind: PlanKind, month: string) {
  haptic.open()
  router.push({ pathname: '/proposer', params: { kind, month } })
}

export function openOutside(month: string) {
  haptic.open()
  router.push({ pathname: '/hors-budget', params: { month } })
}

/** Opérations on what a line counts; a panel closes first. */
export function openOperations(search: TransactionsSearch, fromPanel = false) {
  haptic.open()
  setSearch(search)
  if (fromPanel) router.back()
  router.navigate('/transactions')
}

/** What the `/ligne-commune` panel opens on. */
export interface SharedLineParams {
  budget: string
  month: string
  /** Without one: a new line. */
  line?: string
}

/** A shared budget's line, or a new one. */
export function openSharedLine(params: SharedLineParams) {
  haptic.open()
  router.push({ pathname: '/ligne-commune', params: { ...params } })
}

/** « Avec Alex »: the shared budget as a page. */
export function openSharedBudget(budget: string) {
  haptic.open()
  router.push({ pathname: '/shared-budgets/[id]', params: { id: budget } })
}

/** « Budget commun »: who to start one with. */
export function openStartShared() {
  haptic.open()
  router.push('/budget-commun')
}
