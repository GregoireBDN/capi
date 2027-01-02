import { valueRemoval } from '@capi/shared/account-values'
import { holdsTitles } from '@capi/shared/accounts'
import type { ComponentProps } from 'react'
import type { AccountDto } from '#/api/types.gen'
import { PastValue } from './PastValue'
import { SnapshotEditor } from './SnapshotEditor'
import type { ValueEditing } from './ValueHistory'

type Editor = Omit<
  ComponentProps<typeof SnapshotEditor>,
  'open' | 'onOpenChange' | 'snapshot' | 'statement' | 'account'
>

/**
 * What the values' list of an account opens: the editor, to add or correct
 * one; in a PEA or a compte-titres, made of its titles (#1955), only a value
 * that can be deleted, read.
 */
export function valueEditing(
  account: AccountDto,
  editor: Editor,
  statements: ReadonlyMap<string, string> | undefined,
): ValueEditing {
  const fromStatement = (date: string) => statements?.has(date) ?? false
  if (holdsTitles(account.type))
    return {
      adds: false,
      opens: ({ source, date }) =>
        valueRemoval(source, fromStatement(date)) !== null,
      editor: (toList, snapshot) =>
        snapshot && (
          <PastValue
            account={account}
            snapshot={snapshot}
            statement={fromStatement(snapshot.date)}
            onBack={toList}
          />
        ),
    }
  return {
    adds: true,
    editor: (toList, snapshot) => (
      <SnapshotEditor
        {...editor}
        account={account}
        open
        onOpenChange={(open) => !open && toList()}
        snapshot={snapshot}
      />
    ),
  }
}
