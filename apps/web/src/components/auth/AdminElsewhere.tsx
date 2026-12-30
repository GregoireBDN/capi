import { Button } from '@capi/ui'
import { ADMIN_ELSEWHERE_LABEL } from '@capi/shared/admin-site'
import type { AdminElsewhere as Refusal } from '@capi/shared/admin-site'
import { CrownIcon } from 'lucide-react'

/**
 * The admin account at Capi's sign-in (#1764, the owner: « je vais me
 * confondre entre Capi et Capi Admin »): it opens on its own site only, so the
 * form gives way to the key that leads there.
 */
export function AdminElsewhere({
  link,
  onBack,
}: Refusal & { onBack: () => void }) {
  return (
    <div role="alert" className="space-y-3">
      <h1 className="font-heading pb-1 text-center text-lg font-semibold tracking-tight text-balance">
        {ADMIN_ELSEWHERE_LABEL}
      </h1>
      {link && (
        <Button asChild size="xl" fullWidth>
          <a href={link}>
            <CrownIcon />
            Ouvrir Capi Admin
          </a>
        </Button>
      )}
      <Button
        type="button"
        variant="secondary"
        ghost
        size="lg"
        fullWidth
        onClick={onBack}
      >
        Changer de compte
      </Button>
    </div>
  )
}
