import { Button } from '@capi/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { LockKeyholeOpenIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { StateDisc } from '#/components/security/StateDisc'
import { protectDataWithPasskey } from '#/lib/passkeys'
import { dataKeyKeys, dataKeyQuery } from './queries'

/**
 * In the « Face ID » sheet (ADR 0011 B1, #745): whether Face ID also opens
 * the user's data, one line, « Activer » while a passkey does not. Hidden
 * without a data key, without a passkey, or while the data is closed here.
 */
export function DataKeyPasskeys() {
  const queryClient = useQueryClient()
  const status = useQuery(dataKeyQuery)
  const [pending, setPending] = useState(false)
  const data = status.data
  if (!data?.hasKey || !data.unlocked || data.passkeysTotal === 0) return null

  async function protect() {
    setPending(true)
    const result = await protectDataWithPasskey()
    setPending(false)
    if (result.status === 'ok') {
      toast.success('Face ID ouvre aussi vos données')
      await queryClient.invalidateQueries({ queryKey: dataKeyKeys.all })
    } else if (result.status === 'unsupported') {
      toast.error('Ce navigateur ou cette passkey ne le permet pas.')
    } else if (result.status === 'error') {
      toast.error(result.message)
    }
  }

  const all = data.passkeysProtected >= data.passkeysTotal
  return (
    <div className="flex min-h-12 items-center gap-2.5 px-1">
      <span
        aria-hidden
        className="bg-chart-4 grid size-9 shrink-0 place-items-center rounded-full text-white [&_svg]:size-5"
      >
        <LockKeyholeOpenIcon />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        Ouvre mes données
      </span>
      {all ? (
        <StateDisc state={{ kind: 'on', label: 'Oui' }} />
      ) : (
        <Button
          variant="secondary"
          size="sm"
          loading={pending}
          onClick={() => void protect()}
        >
          Activer
        </Button>
      )}
    </div>
  )
}
