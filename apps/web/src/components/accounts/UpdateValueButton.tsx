import { TITLES_DUE } from '@capi/shared/account-values'
import { holdsTitles } from '@capi/shared/accounts'
import { Button } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { PencilLineIcon } from 'lucide-react'
import { useState } from 'react'
import type { AccountType } from '#/api/types.gen'
import { accountLinkSearch } from '#/components/account-core'
import type { AccountOrigin } from '#/components/account-core'
import { ROUTES } from '#/lib/routes'
import { currentDay } from '@capi/shared/calendar'
import { SnapshotEditor } from './SnapshotEditor'

interface UpdateValueButtonProps {
  account: {
    id: string
    name: string
    type: AccountType
    balanceOnly?: boolean
  }
  /** `icon`: a compact button for list rows; `label`: "Mettre à jour". */
  display?: 'icon' | 'label'
  /** Where the account's page goes back to, when the key opens it. */
  from?: AccountOrigin
}

/**
 * "Mettre à jour la valeur" of an investment account, from any list: opens
 * the value editor dated today (Europe/Paris), the value field focused. A PEA
 * or a compte-titres has no value to type (#1955): its page, with its titles.
 */
export function UpdateValueButton({
  account,
  display = 'icon',
  from = 'accounts',
}: UpdateValueButtonProps) {
  const [open, setOpen] = useState(false)
  if (holdsTitles(account.type))
    return (
      <Button asChild size="sm" variant="secondary" outline>
        <Link
          to={ROUTES.account}
          params={{ accountId: account.id }}
          search={accountLinkSearch(from)}
          aria-label={`${TITLES_DUE.open} : ${account.name}`}
        >
          {TITLES_DUE.open}
        </Link>
      </Button>
    )
  return (
    <>
      {display === 'icon' ? (
        <Button
          variant="secondary"
          ghost
          iconOnly
          aria-label={`Mettre à jour « ${account.name} »`}
          title="Mettre à jour la valeur"
          onClick={() => setOpen(true)}
        >
          <PencilLineIcon />
        </Button>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          outline
          iconStart={<PencilLineIcon />}
          aria-label={`Mettre à jour « ${account.name} »`}
          onClick={() => setOpen(true)}
        >
          Mettre à jour
        </Button>
      )}
      <SnapshotEditor
        open={open}
        onOpenChange={setOpen}
        account={account}
        today={currentDay()}
        // A « Solde seul » account's balance (#775): no invested amount.
        withContributions={!account.balanceOnly}
        balance={account.balanceOnly}
      />
    </>
  )
}
