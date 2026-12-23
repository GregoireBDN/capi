import { createContext, useContext } from 'react'
import type { ComponentType } from 'react'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'

/** The correction a rule can be created from. */
export interface RuleOffer {
  transaction: TransactionDto
  category: CategoryDto
}

/**
 * The rule panel filled in from a correction (#1264), as the banner opens
 * it: it lives in `rules`, which imports this folder, so it is handed in
 * through `CorrectionRuleProvider` instead of imported here (as the
 * transaction editor, `editor-slot.tsx`).
 */
export interface CorrectionRuleProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  offer: RuleOffer
  /** The rule is saved and applied: the offer is over. */
  onDone: () => void
}

const CorrectionRuleContext =
  createContext<ComponentType<CorrectionRuleProps> | null>(null)

/** Gives the pages below it the rule panel their banner opens. */
export const CorrectionRuleProvider = CorrectionRuleContext.Provider

/** The panel handed in by `CorrectionRuleProvider`; nothing without one. */
export function CorrectionRule(props: CorrectionRuleProps) {
  const Panel = useContext(CorrectionRuleContext)
  return Panel ? <Panel {...props} /> : null
}
