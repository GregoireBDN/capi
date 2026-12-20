import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { TabBarAction } from '@capi/ui'
import {
  ChooseKindProvider,
  ManualTransactionSheet,
} from '#/components/expenses'

/**
 * The tab bar's « + » (#1242, the owner's « A · Direct »): a tap opens
 * adding an expense on its amount, the kind switch at its top (Dépense ·
 * Revenu · Virement). Nothing else behind it (the owner, 2026-12-20): an
 * expense paid for someone is one of the expense's options, and a
 * statement is imported from Menu › Relevés.
 */
export function AddButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <TabBarAction
        icon={<PlusIcon aria-hidden />}
        label="Ajouter"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      />
      <ChooseKindProvider value>
        <ManualTransactionSheet open={open} onOpenChange={setOpen} />
      </ChooseKindProvider>
    </>
  )
}
