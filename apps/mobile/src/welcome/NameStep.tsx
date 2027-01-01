import type { AccountKind } from '@capi/shared/dashboard'
import { useState } from 'react'
import { Failure } from '#/auth/AuthFrame'
import { useAttempt } from '#/auth/use-attempt'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { Card } from '#/ui/Card'
import { TextField } from '#/ui/TextField'
import { renameAccount } from './flow'
import { Key, Title } from './parts'
import { Foot, KeyPair, Rise } from './Stage'

export interface NamedAccount {
  id: string
  name: string
  type: AccountKind
}

/** The name of an account of « Tu as », touched there to change it. */
export function NameStep({
  account,
  onDone,
}: {
  account: NamedAccount
  onDone: () => void
}) {
  const [name, setName] = useState(account.name)
  const { busy, failure, run } = useAttempt()
  const save = () =>
    void run(async () => {
      if (name.trim() === '') return
      await renameAccount(account.id, name.trim())
      haptic.done()
      onDone()
    }, 'Pas enregistré, réessaie')
  return (
    <>
      <Rise at={0}>
        <Title title="Son nom" />
      </Rise>
      <Rise at={1}>
        <Card style={{ padding: 8 }}>
          <TextField
            autoFocus
            icon={ACCOUNT_ICONS[account.type].icon}
            label="Nom du compte"
            value={name}
            maxLength={60}
            returnKeyType="done"
            onSubmitEditing={save}
            onChange={setName}
          />
        </Card>
      </Rise>
      <Failure>{failure}</Failure>
      <Foot>
        <KeyPair
          back={<Key quiet label="Retour" onPress={onDone} />}
          on={
            <Key
              label="Enregistrer"
              busy={busy}
              disabled={name.trim() === ''}
              onPress={save}
            />
          }
        />
      </Foot>
    </>
  )
}
