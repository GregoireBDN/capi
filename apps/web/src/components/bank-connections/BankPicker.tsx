import {
  ItemRow,
  SearchField,
  Sheet,
  SheetBar,
  SheetDescription,
  Skeleton,
  Spinner,
  useIsMobile,
} from '@capi/ui'
import { findBanks } from '@capi/shared/bank-connection'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { AccountDto } from '#/api'
import { FormSheetBody, HalfSheetContent } from '#/components/sheets'
import { BankTile } from './parts'
import { bankErrorMessage, banksQuery, startConsent } from './queries'
import { useBankPage } from './use-bank-update'

/** « Ma banque »: the banks to connect; one tap goes to the bank's page. */
export function BankPicker({
  open,
  accounts,
  onClose,
}: {
  open: boolean
  accounts: readonly AccountDto[]
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <HalfSheetContent isMobile={isMobile} tall>
        <SheetBar title="Ma banque" />
        <SheetDescription className="sr-only">
          Choisir la banque à relier
        </SheetDescription>
        <FormSheetBody className="pt-1 pb-6">
          <BankChoices accounts={accounts} />
        </FormSheetBody>
      </HalfSheetContent>
    </Sheet>
  )
}

/**
 * The banks to connect, searched: one tap goes to the bank's page. In the
 * panel above, and on the welcome's own screen.
 */
export function BankChoices({
  accounts,
  onLeave,
}: {
  accounts: readonly AccountDto[]
  /** Just before leaving for the bank's page. */
  onLeave?: () => void
}) {
  const [query, setQuery] = useState('')
  const banks = useQuery(banksQuery)
  const leave = useBankPage(startConsent)
  const going = leave.isPending || leave.isSuccess
  const found = findBanks(banks.data ?? [], accounts, query)
  return (
    <>
      <SearchField
        aria-label="Rechercher une banque"
        placeholder="Rechercher"
        autoComplete="off"
        value={query}
        onValueChange={setQuery}
      />
      {banks.isPending && (
        <Skeleton className="h-64 w-full" aria-label="Chargement des banques" />
      )}
      {banks.isError && (
        <p role="alert" className="text-destructive px-1 text-sm">
          {bankErrorMessage(banks.error)}
        </p>
      )}
      {banks.isSuccess && found.length === 0 && (
        <p className="text-muted-foreground px-1 text-sm">Aucune banque.</p>
      )}
      {found.length > 0 && (
        <ul className="card-surface rounded-card p-2">
          {found.map((bank) => (
            <li key={`${bank.provider}:${bank.name}`}>
              <ItemRow
                leading={<BankTile name={bank.name} />}
                title={bank.name}
                disabled={going}
                trailing={
                  going && leave.variables.name === bank.name ? (
                    <Spinner className="size-4" />
                  ) : undefined
                }
                onClick={() => {
                  onLeave?.()
                  leave.mutate(bank)
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
