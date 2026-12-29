import { SECURITY_ROWS } from '@capi/shared/security-list'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { ScriptKeys } from '#/components/access'
import { accessTokensQuery } from '#/components/access-tokens'
import { PasskeySheet } from '#/components/passkeys'
import { isAdminAccount } from '#/lib/admin-account'
import { useAuth } from '#/lib/auth-context'
import { useModules } from '#/lib/modules'
import { SecurityRow } from './SecurityRow'

/**
 * « Outils connectés » (#1053): the keys a script reads Capi with, how many on
 * the right. They are listed once, with the assistants' accesses (#1291): the
 * row leads to the Assistants page. While « Assistant IA » is off that page
 * is closed, so the keys and « Nouvelle clé » open here, in a sheet: a
 * script never depends on that switch.
 */
export function ScriptsRow({ email }: { email: string }) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const assistantsOn = useModules()('assistant')
  // The admin account reads no data (#704): no key for it.
  const { user } = useAuth()
  const admin = user !== null && isAdminAccount(user)
  const count = useQuery({ ...accessTokensQuery, enabled: !admin }).data?.length
  if (admin) return null
  return (
    <>
      <SecurityRow
        row="tools"
        block="connected"
        value={count ? `${count}` : undefined}
        onClick={() =>
          assistantsOn ? void navigate({ to: '/assistants' }) : setOpen(true)
        }
      />
      <PasskeySheet
        open={open}
        onOpenChange={setOpen}
        title={SECURITY_ROWS.tools.label}
        description="Pour qu’un autre outil lise Capi."
      >
        <ScriptKeys email={email} />
      </PasskeySheet>
    </>
  )
}
