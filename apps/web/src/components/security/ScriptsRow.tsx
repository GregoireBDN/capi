import { useQuery } from '@tanstack/react-query'
import { TerminalIcon } from 'lucide-react'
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
 * « Scripts » (#1053): the keys a script reads Capi with, their count as a
 * disc. They are listed once, with the assistants' accesses (#1291): the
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
        icon={TerminalIcon}
        title="Scripts"
        state={
          count === undefined
            ? undefined
            : count > 0
              ? {
                  kind: 'count',
                  count,
                  label: `${count} clé${count > 1 ? 's' : ''}`,
                }
              : { kind: 'add', label: 'Ajouter' }
        }
        onClick={() =>
          assistantsOn ? void navigate({ to: '/assistants' }) : setOpen(true)
        }
      />
      <PasskeySheet
        open={open}
        onOpenChange={setOpen}
        title="Scripts"
        description="Une clé pour qu’un script lise Capi."
      >
        <ScriptKeys email={email} />
      </PasskeySheet>
    </>
  )
}
