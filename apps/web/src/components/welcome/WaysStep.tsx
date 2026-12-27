import { IconDisc } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { FileUpIcon, LandmarkIcon, WalletIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BankPicker, bankConnectionsQuery } from '#/components/bank-connections'
import { accountsQuery, isImportedAccount } from '#/lib/queries'
import { Later, StepTitle } from './parts'

const STATEMENT_TYPES =
  '.csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,.pdf,application/pdf'

function Way({
  icon,
  label,
  onSelect,
}: {
  icon: ReactNode
  label: string
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="card-surface rounded-card flex min-h-28 w-full flex-col items-center justify-center gap-2 p-3 font-medium"
    >
      <IconDisc color="var(--primary)" tone="tint" size="lg">
        {icon}
      </IconDisc>
      <span className="cap-trim">{label}</span>
    </button>
  )
}

/**
 * 1. The only choice: where the operations come from. « Relier ma banque »
 * shows only where a bank can be connected; a statement opens the file
 * picker at once; a balance is typed on the next screen.
 */
export function WaysStep({
  name,
  onFile,
  onBalance,
}: {
  name: string
  onFile: (file: File) => void
  onBalance: () => void
}) {
  const banks = useQuery(bankConnectionsQuery)
  const accounts = useQuery(accountsQuery)
  const input = useRef<HTMLInputElement>(null)
  const [picking, setPicking] = useState(false)
  const withBank = banks.data?.available === true
  return (
    <>
      <StepTitle title={`Bienvenue, ${name}`} note="Regardons ton mois." />
      <div
        className={
          withBank
            ? 'grid gap-4 sm:grid-cols-3'
            : 'mx-auto grid w-full gap-4 sm:max-w-md sm:grid-cols-2'
        }
      >
        {withBank && (
          <Way
            icon={<LandmarkIcon />}
            label="Relier ma banque"
            onSelect={() => setPicking(true)}
          />
        )}
        <Way
          icon={<FileUpIcon />}
          label="Déposer un relevé"
          onSelect={() => input.current?.click()}
        />
        <Way
          icon={<WalletIcon />}
          label="Taper mon solde"
          onSelect={onBalance}
        />
      </div>
      <input
        ref={input}
        type="file"
        accept={STATEMENT_TYPES}
        aria-label="Relevé à déposer"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Emptied, so the same file can be picked again.
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
      <div className="mt-auto sm:mt-0">
        <Later />
      </div>
      {withBank && (
        <BankPicker
          open={picking}
          accounts={(accounts.data ?? []).filter(isImportedAccount)}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  )
}
