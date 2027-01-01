import { Button, Input } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PencilIcon } from 'lucide-react'
import { useState } from 'react'
import {
  accountErrorMessage,
  afterAccountsChanged,
  updateAccount,
} from '#/components/account-core'
import { BARE_TEXT } from '#/components/sheets'
import { toast } from '#/lib/toast'
import { cn } from '@capi/ui/lib/utils'
import { StepTitle } from './parts'

export interface NamedAccount {
  id: string
  name: string
}

/** The name of an account of « Tu as », touched there to change it. */
export function NameStep({
  account,
  onDone,
}: {
  account: NamedAccount
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(account.name)
  const save = useMutation({
    mutationFn: async () => {
      await updateAccount(account.id, { name: name.trim() })
      await afterAccountsChanged(queryClient)
    },
    onSuccess: onDone,
    onError: (error) => toast.error(accountErrorMessage(error)),
  })
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault()
        if (name.trim() !== '') save.mutate()
      }}
    >
      <StepTitle title="Son nom" />
      <div className="card-surface rounded-card flex min-h-[64px] items-center gap-3 px-4">
        <Input
          aria-label="Nom du compte"
          value={name}
          maxLength={60}
          autoComplete="off"
          // The one thing to do on this screen.
          autoFocus
          onFocus={(event) => event.target.select()}
          onChange={(event) => setName(event.target.value)}
          className={cn(
            BARE_TEXT,
            'text-left text-[20px] font-semibold md:text-[20px]',
          )}
        />
        <PencilIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2 sm:mt-0">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          fullWidth
          disabled={save.isPending}
          onClick={onDone}
        >
          Retour
        </Button>
        <Button
          type="submit"
          size="lg"
          fullWidth
          disabled={name.trim() === ''}
          loading={save.isPending}
        >
          Enregistrer
        </Button>
      </div>
    </form>
  )
}
