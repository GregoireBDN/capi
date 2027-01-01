import {
  ChooseKindProvider
  
} from '#/components/transactions'
import type {TransactionEditorProps} from '#/components/transactions';
import { ManualTransactionSheet } from './ManualTransactionSheet'

/** Adds an operation from a « + », its kind chosen over the amount (#1242). */
export function AddOperationSheet(
  props: Pick<
    TransactionEditorProps,
    'open' | 'onOpenChange' | 'initialAccountId'
  >,
) {
  return (
    <ChooseKindProvider value>
      <ManualTransactionSheet {...props} />
    </ChooseKindProvider>
  )
}
