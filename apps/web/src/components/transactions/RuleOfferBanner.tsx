import { Button } from '@capi/ui'
import { SparklesIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { CategoryBadge } from './CategoryBadge'
import { displayLabel } from '@capi/shared/transaction-labels'
import { CorrectionRule } from './rule-slot'
import type { RuleOffer } from './rule-slot'

interface RuleOfferBannerProps {
  offer: RuleOffer
  /** Ignored, or its rule created: the banner goes. */
  onDismiss: () => void
}

/**
 * Sticky banner shown after a category correction, offering to turn it into a
 * rule for similar transactions: opens the rule panel, filled in (#1264).
 */
export function RuleOfferBanner({ offer, onDismiss }: RuleOfferBannerProps) {
  const [creating, setCreating] = useState(false)
  return (
    <div
      role="region"
      aria-label="Créer une règle"
      className="glass-panel sticky top-[calc(var(--page-header,0px)+1rem)] z-10 flex flex-col gap-3 rounded-card p-3 lg:flex-row lg:items-center"
    >
      <p className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm">
        <span className="break-words">
          « {displayLabel(offer.transaction)} » classée dans
        </span>
        <CategoryBadge category={offer.category} />
      </p>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          iconStart={<SparklesIcon />}
          className="h-auto min-h-8 flex-1 py-1.5 whitespace-normal lg:flex-none"
          onClick={() => setCreating(true)}
        >
          Créer une règle pour les opérations similaires
        </Button>
        <Button
          size="sm"
          variant="secondary"
          ghost
          iconOnly
          aria-label="Ignorer"
          onClick={onDismiss}
        >
          <XIcon />
        </Button>
      </div>
      <CorrectionRule
        open={creating}
        onOpenChange={setCreating}
        offer={offer}
        onDone={onDismiss}
      />
    </div>
  )
}
